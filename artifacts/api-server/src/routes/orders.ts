import { Router } from "express";
import { and, eq } from "drizzle-orm";
import { db, ordersTable, orderItemsTable, cartItemsTable, couponRedemptionsTable } from "@workspace/db";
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
import { verifiedOrderIdentity } from "../lib/customer-identity";
import { LineError } from "../lib/variant-commerce";
import { normaliseCouponCodes, quoteCart } from "../lib/checkout-totals";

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
    taxableBase: num(order.taxableBase),
    shippingTotal: num(order.shippingTotal),
    walletApplied: num(order.walletApplied),
    createdAt: order.createdAt.toISOString(),
    invoiceRequestedAt: order.invoiceRequestedAt?.toISOString() ?? null,
    items: items.map(({ barcode: _b, ...item }) => ({ ...item, price: Number(item.price), subtotal: Number(item.subtotal), vatRate: num(item.vatRate), vatAmount: num(item.vatAmount), discountAmount: num(item.discountAmount), lineTotal: num(item.lineTotal) })),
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

/** Server-authoritative totals for the cart and checkout pages. Read-only: never creates an order. */
router.post("/checkout/quote", async (req, res): Promise<void> => {
  const body = req.body as { sessionId?: unknown; couponCodes?: unknown };
  const codes = normaliseCouponCodes(body?.couponCodes);
  if (typeof body?.sessionId !== "string" || !body.sessionId || body.sessionId.length > 200 || !codes) {
    res.status(400).json({ error: "Valid sessionId and coupon codes are required" });
    return;
  }
  try {
    res.json(await quoteCart(db, body.sessionId, codes));
  } catch (err) {
    if (err instanceof LineError) { res.status(400).json({ error: err.message, code: err.code }); return; }
    req.log.error({ err }, "Failed to quote checkout");
    res.status(500).json({ error: "Failed to quote checkout" });
  }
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
    const couponCodes = normaliseCouponCodes((req.body as { couponCodes?: unknown }).couponCodes);
    if (!couponCodes) {
      res.status(400).json({ error: "Invalid coupon codes" });
      return;
    }
    const identity = verifiedOrderIdentity(req);
    const order = await db.transaction(async (tx) => {
      // Same calculator as the cart/checkout quote, in strict mode with locks: drafts, foreign or unsaleable
      // packs, undecided tax treatment and invalid coupons all abort the order.
      const q = await quoteCart(tx, sessionId, couponCodes, { lock: true, strict: true });
      const [created] = await tx.insert(ordersTable).values({
        orderNumber: generateOrderNumber(),
        status: "pending",
        paymentStatus: "unpaid",
        subtotal: String(q.subtotal),
        discountTotal: String(q.discountTotal),
        discountSnapshot: q.appliedCoupons,
        vatTotal: String(q.vatTotal),
        taxableBase: String(q.taxableBase),
        shippingTotal: q.shipping == null ? null : String(q.shipping),
        walletApplied: null,
        total: String(q.total),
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
      await tx.insert(orderItemsTable).values(q.lines.map((item) => ({
        orderId: created.id,
        productId: item.productId,
        productName: item.displayName,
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
        vatAmount: String(item.vatAmount),
        discountAmount: String(item.discount),
        lineTotal: String(item.lineTotal),
      })));
      for (const a of q.appliedCoupons) {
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
  const title = unpaid ? (ar ? "فاتورة مبدئية غير مدفوعة" : "UNPAID PROFORMA — NOT A TAX INVOICE") : (ar ? "ملخص طلب مدفوع" : "Paid order summary");
  const pct = (r: number | null) => (r == null ? "—" : `${r}%`);
  const treatment = (t: string | null) => t === "inclusive" ? (ar ? "شامل" : "Incl.") : t === "exclusive" ? (ar ? "غير شامل" : "Excl.") : "—";
  const rows = response.items.map((item) => `<tr><td>${escapeHtml(item.productName)}</td><td>${escapeHtml(item.productSku)}</td><td>${item.quantity}</td><td>${sarHtml(item.price)}</td><td>${sarHtml(item.subtotal)}</td><td>${item.discountAmount ? sarHtml(item.discountAmount) : "—"}</td><td>${pct(item.vatRate)} ${treatment(item.priceTaxInclusion)}</td><td>${item.vatAmount != null ? sarHtml(item.vatAmount) : "—"}</td><td>${sarHtml(item.lineTotal ?? item.subtotal)}</td></tr>`).join("");
  const sum = (label: string, v: number | null | undefined, neg = false) => (v == null ? "" : `<tr><td>${label}</td><td>${neg && v ? "−" : ""}${sarHtml(v)}</td></tr>`);
  const subtotal = response.subtotal ?? response.items.reduce((s, i) => s + i.subtotal, 0);
  const totals = `<table style="width:auto;margin-inline-start:auto">${sum(ar ? "المجموع الفرعي" : "Subtotal", subtotal)}${sum(ar ? "الخصم" : "Discount", response.discountTotal, true)}${sum(ar ? "الوعاء الضريبي" : "Taxable base", response.taxableBase)}${sum(ar ? "ضريبة القيمة المضافة" : "VAT", response.vatTotal)}${sum(ar ? "الشحن" : "Shipping", response.shippingTotal)}</table>`;
  const head = [ar ? "المنتج" : "Product", "SKU", ar ? "الكمية" : "Qty", ar ? "السعر" : "Price", ar ? "المجموع" : "Subtotal", ar ? "الخصم" : "Discount", ar ? "الضريبة" : "VAT rate", ar ? "مبلغ الضريبة" : "VAT", ar ? "الإجمالي" : "Line total"].map(h => `<th>${h}</th>`).join("");
  const html = `<!doctype html><html lang="${ar ? "ar" : "en"}" dir="${ar ? "rtl" : "ltr"}"><head><meta charset="utf-8"><title>${escapeHtml(title)}</title><style>body{font-family:Arial,sans-serif;margin:40px;color:#17252a}table{width:100%;border-collapse:collapse;margin-top:24px}th,td{border:1px solid #bbb;padding:8px;text-align:start}.notice{padding:12px;background:#fff3cd;font-weight:bold}</style></head><body><h1>${escapeHtml(title)}</h1>${unpaid ? `<p class="notice">${escapeHtml(ar ? "طلب غير مدفوع — ليست فاتورة ضريبية" : "Payment unavailable. This unpaid document is a proforma, not a tax invoice.")}</p>` : `<p class="notice">${escapeHtml(ar ? "ملخص طلب — الفاتورة الضريبية تصدر من نظام ERP" : "Order summary — the tax invoice is issued by the ERP")}</p>`}<p>${ar ? "رقم الطلب" : "Order"}: ${escapeHtml(response.orderNumber)}<br>${ar ? "التاريخ" : "Date"}: ${escapeHtml(response.createdAt)}<br>${ar ? "العميل" : "Customer"}: ${escapeHtml(response.customerName)}<br>${ar ? "العنوان" : "Address"}: ${escapeHtml(response.shippingAddress)}</p><table><thead><tr>${head}</tr></thead><tbody>${rows}</tbody></table>${totals}<h2>${ar ? "الإجمالي" : "Total"}: ${sarHtml(response.total)}</h2></body></html>`;
  res.setHeader("Content-Type", "text/html; charset=utf-8");
  res.setHeader("Content-Disposition", `attachment; filename="${unpaid ? "proforma" : "order-summary"}-${response.orderNumber}.html"`);
  res.send(html);
});

export default router;