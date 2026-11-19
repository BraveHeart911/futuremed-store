import { Router } from "express";
import { and, eq } from "drizzle-orm";
import { db, ordersTable, orderItemsTable, cartItemsTable, productsTable } from "@workspace/db";
import {
  CreateOrderBody,
  DownloadOrderInvoiceParams,
  DownloadOrderInvoiceQueryParams,
  GetOrderParams,
  GetOrderQueryParams,
  RequestOrderInvoiceBody,
  RequestOrderInvoiceParams,
} from "@workspace/api-zod";
import { escapeHtml, hasSubmittedPaymentClaim, validateAndPriceLines } from "../lib/order-safety";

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
  return {
    ...order,
    total: Number(order.total),
    createdAt: order.createdAt.toISOString(),
    invoiceRequestedAt: order.invoiceRequestedAt?.toISOString() ?? null,
    items: items.map((item) => ({ ...item, price: Number(item.price), subtotal: Number(item.subtotal) })),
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
    const order = await db.transaction(async (tx) => {
      const rows = await tx
        .select({
          productId: cartItemsTable.productId,
          status: productsTable.status,
          productName: productsTable.name,
          productSku: productsTable.sku,
          price: productsTable.price,
          inStock: productsTable.inStock,
          stockQty: productsTable.stockQty,
          quantity: cartItemsTable.quantity,
        })
        .from(cartItemsTable)
        .innerJoin(productsTable, eq(cartItemsTable.productId, productsTable.id))
        .where(eq(cartItemsTable.sessionId, sessionId))
        .for("share", { of: productsTable });
      if (rows.some(row => row.status !== "published")) throw new Error("Product is unavailable");
      const priced = validateAndPriceLines(rows);
      const [created] = await tx.insert(ordersTable).values({
        orderNumber: generateOrderNumber(),
        status: "pending",
        paymentStatus: "unpaid",
        total: String(priced.total),
        customerName,
        customerEmail,
        customerPhone,
        shippingAddress,
        notes: notes ?? null,
        moyasarPaymentId: null,
        sessionId,
      }).returning();
      await tx.insert(orderItemsTable).values(priced.items.map((item) => ({
        orderId: created.id,
        productId: item.productId,
        productName: item.productName,
        productSku: item.productSku,
        price: String(item.price),
        quantity: item.quantity,
        subtotal: String(item.subtotal),
      })));
      await tx.delete(cartItemsTable).where(eq(cartItemsTable.sessionId, sessionId));
      return created;
    });
    res.status(201).json(await buildOrderResponse(order.id));
  } catch (err) {
    const message = err instanceof Error ? err.message : "";
    if (message === "Cart is empty" || message.includes("unavailable") || message.includes("invalid price")) {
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
  const rows = response.items.map((item) => `<tr><td>${escapeHtml(item.productName)}</td><td>${escapeHtml(item.productSku)}</td><td>${item.quantity}</td><td>${item.price.toFixed(2)}</td><td>${item.subtotal.toFixed(2)}</td></tr>`).join("");
  const html = `<!doctype html><html lang="${ar ? "ar" : "en"}" dir="${ar ? "rtl" : "ltr"}"><head><meta charset="utf-8"><title>${escapeHtml(title)}</title><style>body{font-family:Arial,sans-serif;margin:40px;color:#17252a}table{width:100%;border-collapse:collapse;margin-top:24px}th,td{border:1px solid #bbb;padding:8px;text-align:start}.notice{padding:12px;background:#fff3cd;font-weight:bold}</style></head><body><h1>${escapeHtml(title)}</h1>${unpaid ? `<p class="notice">${escapeHtml(ar ? "طلب غير مدفوع — ليست فاتورة ضريبية" : "Payment unavailable. This unpaid document is a proforma, not a tax invoice.")}</p>` : ""}<p>${ar ? "رقم الطلب" : "Order"}: ${escapeHtml(response.orderNumber)}<br>${ar ? "التاريخ" : "Date"}: ${escapeHtml(response.createdAt)}<br>${ar ? "العميل" : "Customer"}: ${escapeHtml(response.customerName)}<br>${ar ? "العنوان" : "Address"}: ${escapeHtml(response.shippingAddress)}</p><table><thead><tr><th>${ar ? "المنتج" : "Product"}</th><th>SKU</th><th>${ar ? "الكمية" : "Qty"}</th><th>${ar ? "السعر" : "Price"}</th><th>${ar ? "المجموع" : "Subtotal"}</th></tr></thead><tbody>${rows}</tbody></table><h2>${ar ? "الإجمالي" : "Total"}: ${response.total.toFixed(2)} SAR</h2></body></html>`;
  res.setHeader("Content-Type", "text/html; charset=utf-8");
  res.setHeader("Content-Disposition", `attachment; filename="${unpaid ? "proforma" : "invoice"}-${response.orderNumber}.html"`);
  res.send(html);
});

export default router;