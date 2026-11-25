import { Router } from "express";
import { db, ordersTable, orderItemsTable, quotesTable } from "@workspace/db";
import { eq } from "drizzle-orm";
import { AdminUpdateOrderBody, AdminUpdateOrderParams } from "@workspace/api-zod";
import productAdminRouter from "./admin-products";
import { handleSettlementEvent, withTransaction } from "../lib/wallet";

const router = Router();
router.use(productAdminRouter);

// Existing order and quote behavior is unchanged.
router.get("/admin/orders", async (req, res): Promise<void> => {
  try {
    const orders = await db.select().from(ordersTable).orderBy(ordersTable.createdAt);
    const result = await Promise.all(
      orders.map(async (order) => {
        const items = await db.select().from(orderItemsTable).where(eq(orderItemsTable.orderId, order.id));
        return {
          ...order,
          total: Number(order.total),
          createdAt: order.createdAt.toISOString(),
          items: items.map(i => ({
            ...i,
            price: Number(i.price),
            subtotal: Number(i.subtotal),
          })),
        };
      })
    );
    res.json(result.reverse());
  } catch (err) {
    req.log.error({ err }, "Failed to list admin orders");
    res.status(500).json({ error: "Failed to list orders" });
  }
});

router.patch("/admin/orders/:id", async (req, res): Promise<void> => {
  try {
    const params = AdminUpdateOrderParams.safeParse({ id: Number(req.params.id) });
    const body = AdminUpdateOrderBody.safeParse(req.body);
    if (!params.success || !body.success) {
      res.status(400).json({ error: "Invalid request" });
      return;
    }
    const { status, paymentStatus, settled, refundedAmount } = body.data;
    // One transaction: the order event and its referral consequence commit together or not at all.
    const result = await withTransaction(async client => {
      const cur = (await client.query("SELECT id, payment_status, settled_at, total::text, refunded_amount::text FROM orders WHERE id = $1 FOR UPDATE", [params.data.id])).rows[0];
      if (!cur) return { error: 404 as const, message: "Order not found" };
      const nextPayment = paymentStatus ?? cur.payment_status;
      if (settled === false && cur.settled_at) return { error: 400 as const, message: "Settlement cannot be undone; record a refund instead" };
      if (settled && nextPayment !== "paid") return { error: 400 as const, message: "Only paid orders can be settled" };
      if (refundedAmount != null) {
        const prev = Number(cur.refunded_amount ?? 0);
        if (refundedAmount < prev || refundedAmount > Number(cur.total)) return { error: 400 as const, message: "Refund must not decrease or exceed the order total" };
      }
      await client.query(`UPDATE orders SET status = $2, payment_status = $3,
          settled_at = CASE WHEN $4::boolean AND settled_at IS NULL THEN now() ELSE settled_at END,
          refunded_amount = coalesce($5::numeric, refunded_amount) WHERE id = $1`,
        [params.data.id, status, nextPayment, settled === true, refundedAmount ?? null]);
      const event = status === "cancelled" ? "cancelled" : refundedAmount != null ? "refunded" : settled === true ? "settled"
        : nextPayment === "paid" ? "payment_confirmed" : "status_changed";
      const { referral } = await handleSettlementEvent(client, params.data.id, event);
      return { referral };
    });
    if (result.error != null) {
      res.status(result.error).json({ error: result.message });
      return;
    }
    const [order] = await db.select().from(ordersTable).where(eq(ordersTable.id, params.data.id));
    const items = await db.select().from(orderItemsTable).where(eq(orderItemsTable.orderId, params.data.id));
    res.json({
      ...order, total: Number(order.total), createdAt: order.createdAt.toISOString(),
      items: items.map(i => ({ ...i, price: Number(i.price), subtotal: Number(i.subtotal) })),
    });
  } catch (err) {
    req.log.error({ err }, "Failed to update order");
    res.status(500).json({ error: "Failed to update order" });
  }
});

router.get("/admin/quotes", async (req, res): Promise<void> => {
  try {
    const quotes = await db.select().from(quotesTable).orderBy(quotesTable.createdAt);
    res.json(quotes.map(q => ({ ...q, createdAt: q.createdAt.toISOString() })).reverse());
  } catch (err) {
    req.log.error({ err }, "Failed to list quotes");
    res.status(500).json({ error: "Failed to list quotes" });
  }
});
export default router;
