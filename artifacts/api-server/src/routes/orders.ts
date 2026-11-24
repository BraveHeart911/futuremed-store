import { Router } from "express";
import { and, eq, inArray, sql } from "drizzle-orm";
import { db, ordersTable, orderItemsTable, cartItemsTable, productsTable, couponsTable, couponRedemptionsTable } from "@workspace/db";
import { evaluateCoupons } from "../lib/commerce-rules";
import { sarHtml } from "../lib/riyal";
import {
  CreateOrderBody,
  DownloadOrderInvoiceParams,
  DownloadOrderInvoiceQueryParams,
  GetOrderParams,
  GetOrderQueryParams,
  RequestOrderInvoiceBody,
  RequestOrderInvoiceParams,
} from "@workspace/api-zod";
import { escapeHtml, hasSubmittedPaymentClaim } from "../lib/order-safety";
import { loadVariants, asVariantCommerce } from "../lib/variant-data";
import { verifiedOrderIdentity } from "../lib/customer-identity";
import { LineError, computeOrderTax, lineName, priceLine } from "../lib/variant-commerce";

const router = Router();
const PAYMENT_UNAVAILABLE = "Online payment is not configured. Orders are submitted as unpaid requests.";

function generateOrderNumber(): string {
  const date = new Date();
  const day = `${date.getFullYear()}${String(date.getMonth() + 1).padStart(2, "0")}${String(date.getDate()).padStart(2, "0")}`;
  return `FMC-${day}-${Math.floor(Math.random() * 900000 + 100000)}`;
}

async function buildOrderResponse(orderId: number) {
  const [order] = await db.select().from(ordersTable).where(eq(ordersTable.id, orderId));
  if (!order) return null;
  const items = await db.select().from(orderItemsTable).where(eq(orderItemsTable.orderId, orderId));
  const num = (v: string | null) => (v == null ? null : Number(v));
  // Barcodes and identity references are internal and never part of the guest-facing order view.
  const { companyId: _c, customerUserId: _u, settledAt: _s, refundedAmount: _r, ...visible } = order;
  return {
    ...visible,
    total: Number(order.total),
    subtotal: num(order.subtotal),
    discountTotal: num(order.discountTotal),
    vatTotal: num(order.vatTotal),
    createdAt: order.createdAt.toISOString(),
    invoiceRequestedAt: order.invoiceRequestedAt?.toISOString() ?? null,
    items: items.map(({ barcode: _b, ...item }) => ({ ...item, price: Number(item.price), subtotal: Number(item.subtotal), vatRate: num(item.vatRate), vatAmount: num(item.vatAmount) })),
  };
}

async function ownedOrder(id: number, sessionId: string) {
  const [order] = await db.select().from(ordersTable).where(eq(ordersTable.id, id));
  if (!order) return { kind: "missing" as const };
  if (!order.sessionId || order.sessionId !== sessionId) return { kind: "forbidden" as const };
  return { kind: "owned" as const, order };
}

router.get("/payment/status", (_req, res): void => {
  res.json({ enabled: false, reason: PAYMENT_UNAVAILABLE });
});

router.post("/orders", async (req, res): Promise<void> => {
  try {
    if (hasSubmittedPaymentClaim(req.body)) {
      res.status(400).json({ error: PAYMENT_UNAVAILABLE });
      return;
    }
    const body = CreateOrderBody.safeParse(req.body);
    if (!body.success) {
      res.status(400).json({ error: "Invalid order data" });
      return;
    }
    const { sessionId, customerName, customerEmail, customerPhone, shippingAddress, notes } = body.data;
    const rawCodes: unknown = (req.body as { couponCodes?: unknown }).couponCodes ?? [];
    if (!Array.isArray(rawCodes) || rawCodes.length > 3 || rawCodes.some(c => typeof c !== "string" || !/^[A-Za-z0-9-]{3,32}$/.test(c))) {
      res.status(400).json({ error: "Invalid coupon codes" });
      return;
    }
    const couponCodes = rawCodes as string[];
    const identity = verifiedOrderIdentity(req);
    const order = await db.transaction(async (tx) => {
      const cart = await tx.select().from(cartItemsTable).where(eq(cartItemsTable.sessionId, sessionId)).orderBy(cartItemsTable.id);
      if (cart.length === 0) throw new Error("Cart is empty");
      const productIds = [...new Set(cart.map(c => c.productId))];
      // Lock products (and their packs) so price/stock/status cannot change mid-checkout.
      const products = await tx.select().from(productsTable).where(inArray(productsTable.id, productIds)).for("share");
      const byId = new Map(products.map(p => [p.id, p]));
      const variantsByProduct = await loadVariants(productIds, tx);
      // Every line is re-priced from server data; drafts, foreign packs and unsaleable packs are rejected.
      const lines = cart.map(c => {
        const product = byId.get(c.productId);
        if (!product) throw new LineError("unavailable", `Product ${c.productId} is unavailable`);
        return priceLine(product, (variantsByProduct.get(c.productId) ?? []).map(asVariantCommerce), c.variantId, c.quantity);
      });
      const priced = { items: lines };
      // Server-side coupon validation. Guests have no company identity until customer auth exists.
      const codes = [...new Set(couponCodes.map(c => c.trim().toUpperCase()))];
      const coupons = codes.length
        ? await tx.select().from(couponsTable).where(inArray(couponsTable.code, codes)).for("update")
        : [];
      if (coupons.length !== codes.length) throw new Error("Coupon unavailable: unknown");
      const usage = new Map<number, { total: number; byCompany: number }>();
      for (const c of coupons) {
        const [u] = await tx.select({ n: sql<number>`count(*)::int` }).from(couponRedemptionsTable).where(eq(couponRedemptionsTable.couponId, c.id));
        usage.set(c.id, { total: u.n, byCompany: 0 });
      }
      const categoryOf = new Map(products.map(p => [p.id, p.categoryId]));
      const discount = evaluateCoupons(coupons.map(c => ({
        id: c.id, code: c.code, kind: c.kind, value: Number(c.value), productIds: c.productIds, categoryIds: c.categoryIds,
        minOrderSar: c.minOrderSar == null ? null : Number(c.minOrderSar), startsAt: c.startsAt, endsAt: c.endsAt,
        usageLimit: c.usageLimit, perCompanyLimit: c.perCompanyLimit, stackable: c.stackable, active: c.active && c.archivedAt == null,
      })), priced.items.map(i => ({ productId: i.productId, categoryId: categoryOf.get(i.productId) ?? null, subtotal: i.subtotal })),
      new Date(), usage, null);
      if (!discount.ok) throw new Error(`Coupon unavailable: ${discount.reason}`);
      const tax = computeOrderTax(lines, discount.discountTotal);
      const [created] = await tx.insert(ordersTable).values({
        orderNumber: generateOrderNumber(),
        status: "pending",
        paymentStatus: "unpaid",
        subtotal: String(discount.subtotal),
        discountTotal: String(discount.discountTotal),
        discountSnapshot: discount.applied,
        vatTotal: String(tax.vatTotal),
        total: String(tax.total),
        // Only a verified server-side identity may set these; guests (all orders today) stay NULL.
        companyId: identity.verified ? identity.companyId : null,
        customerUserId: identity.verified ? identity.customerUserId : null,
        customerName,
        customerEmail,
        customerPhone,
        shippingAddress,
        notes: notes ?? null,
        moyasarPaymentId: null,
        sessionId,
      }).returning();
      await tx.insert(orderItemsTable).values(lines.map((item, i) => ({
        orderId: created.id,
        productId: item.productId,
        productName: lineName(item.productName, item.packLabel),
        productSku: item.productSku,
        price: String(item.price),
        quantity: item.quantity,
        subtotal: String(item.subtotal),
        variantId: item.variantId,
        barcode: item.barcode,
        packLabel: item.packLabel,
        packQuantity: item.packQuantity,
        currency: item.currency,
        vatRate: String(item.vatRate),
        salesUnit: item.salesUnit,
        priceTaxInclusion: item.priceTaxInclusion,
        vatAmount: String(tax.lines[i].vatAmount),
      })));
      for (const a of discount.applied) {
        await tx.insert(couponRedemptionsTable).values({ couponId: a.couponId, orderId: created.id, discountSar: String(a.discount), snapshot: a });
      }
      await tx.delete(cartItemsTable).where(eq(cartItemsTable.sessionId, sessionId));
      return created;
    });
    res.status(201).json(await buildOrderResponse(order.id));
  } catch (err) {
    const message = err instanceof Error ? err.message : "";
    if (err instanceof LineError) {
      res.status(400).json({ error: err.code === "tax_setup_required" ? `Setup required: ${message}` : message, code: err.code });
      return;
    }
    if (message === "Cart is empty" || message.includes("unavailable") || message.includes("invalid price") || message.startsWith("Coupon unavailable")) {
      res.status(400).json({ error: message });
      return;
    }
    req.log.error({ err }, "Failed to create order");
    res.status(500).json({ error: "Failed to create order" });
  }
});

router.get("/orders/:id", async (req, res): Promise<void> => {
  const params = GetOrderParams.safeParse(req.params);
  const query = GetOrderQueryParams.safeParse(req.query);
  if (!params.success || !query.success) {
    res.status(400).json({ error: "Valid id and sessionId are required" });
    return;
  }
  const owned = await ownedOrder(params.data.id, query.data.sessionId);
  if (owned.kind === "missing") res.status(404).json({ error: "Order not found" });
  else if (owned.kind === "forbidden") res.status(403).json({ error: "Not authorized for this order" });
  else res.json(await buildOrderResponse(owned.order.id));
});

router.post("/orders/:id/invoice-request", async (req, res): Promise<void> => {
  const params = RequestOrderInvoiceParams.safeParse(req.params);
  const body = RequestOrderInvoiceBody.safeParse(req.body);
  if (!params.success || !body.success) {
    res.status(400).json({ error: "Valid id and sessionId are required" });
    return;
  }
  const owned = await ownedOrder(params.data.id, body.data.sessionId);
  if (owned.kind === "missing") {
    res.status(404).json({ error: "Order not found" });
    return;
  }
  if (owned.kind === "forbidden") {
    res.status(403).json({ error: "Not authorized for this order" });
    return;
  }
  await db.update(ordersTable).set({ invoiceRequestedAt: new Date() }).where(and(eq(ordersTable.id, params.data.id), eq(ordersTable.sessionId, body.data.sessionId)));
  res.json(await buildOrderResponse(params.data.id));
});

router.get("/orders/:id/invoice", async (req, res): Promise<void> => {
  const params = DownloadOrderInvoiceParams.safeParse(req.params);
  const query = DownloadOrderInvoiceQueryParams.safeParse(req.query);
  if (!params.success || !query.success) {
    res.status(400).json({ error: "Valid id, sessionId and lang are required" });
    return;
  }
  const owned = await ownedOrder(params.data.id, query.data.sessionId);
  if (owned.kind === "missing") {
    res.status(404).json({ error: "Order not found" });
    return;
  }
  if (owned.kind === "forbidden") {
    res.status(403).json({ error: "Not authorized for this order" });
    return;
  }
  const response = await buildOrderResponse(owned.order.id);
  if (!response) {
    res.status(404).json({ error: "Order not found" });
    return;
  }
  const ar = query.data.lang === "ar";
  const unpaid = response.paymentStatus !== "paid";
  const title = unpaid ? (ar ? "فاتورة مبدئية غير مدفوعة" : "UNPAID PROFORMA — NOT A TAX INVOICE") : (ar ? "فاتورة" : "Invoice");
  const rows = response.items.map((item) => `<tr><td>${escapeHtml(item.productName)}</td><td>${escapeHtml(item.productSku)}</td><td>${item.quantity}</td><td>${sarHtml(item.price)}</td><td>${sarHtml(item.subtotal)}</td></tr>`).join("");
  const html = `<!doctype html><html lang="${ar ? "ar" : "en"}" dir="${ar ? "rtl" : "ltr"}"><head><meta charset="utf-8"><title>${escapeHtml(title)}</title><style>body{font-family:Arial,sans-serif;margin:40px;color:#17252a}table{width:100%;border-collapse:collapse;margin-top:24px}th,td{border:1px solid #bbb;padding:8px;text-align:start}.notice{padding:12px;background:#fff3cd;font-weight:bold}</style></head><body><h1>${escapeHtml(title)}</h1>${unpaid ? `<p class="notice">${escapeHtml(ar ? "طلب غير مدفوع — ليست فاتورة ضريبية" : "Payment unavailable. This unpaid document is a proforma, not a tax invoice.")}</p>` : ""}<p>${ar ? "رقم الطلب" : "Order"}: ${escapeHtml(response.orderNumber)}<br>${ar ? "التاريخ" : "Date"}: ${escapeHtml(response.createdAt)}<br>${ar ? "العميل" : "Customer"}: ${escapeHtml(response.customerName)}<br>${ar ? "العنوان" : "Address"}: ${escapeHtml(response.shippingAddress)}</p><table><thead><tr><th>${ar ? "المنتج" : "Product"}</th><th>SKU</th><th>${ar ? "الكمية" : "Qty"}</th><th>${ar ? "السعر" : "Price"}</th><th>${ar ? "المجموع" : "Subtotal"}</th></tr></thead><tbody>${rows}</tbody></table>${response.vatTotal ? `<p>${ar ? "ضريبة القيمة المضافة" : "VAT"}: ${sarHtml(response.vatTotal)}</p>` : ""}<h2>${ar ? "الإجمالي" : "Total"}: ${sarHtml(response.total)}</h2></body></html>`;
  res.setHeader("Content-Type", "text/html; charset=utf-8");
  res.setHeader("Content-Disposition", `attachment; filename="${unpaid ? "proforma" : "invoice"}-${response.orderNumber}.html"`);
  res.send(html);
});

export default router;