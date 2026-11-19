import { Router } from "express";
import { db, ordersTable, orderItemsTable, quotesTable } from "@workspace/db";
import { eq } from "drizzle-orm";
import { AdminUpdateOrderBody, AdminUpdateOrderParams } from "@workspace/api-zod";
import productAdminRouter from "./admin-products";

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
    const updates: Record<string, unknown> = { status: body.data.status };
    if (body.data.paymentStatus) updates.paymentStatus = body.data.paymentStatus;
    const [order] = await db.update(ordersTable).set(updates).where(eq(ordersTable.id, params.data.id)).returning();
    if (!order) {
      res.status(404).json({ error: "Order not found" });
      return;
    }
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
