import { Router } from "express";
import { db, ordersTable, orderItemsTable, productsTable, categoriesTable, quotesTable } from "@workspace/db";
import { eq, count, sum } from "drizzle-orm";

const router = Router();

router.get("/dashboard/stats", async (req, res): Promise<void> => {
  try {
    const [orderStats] = await db
      .select({ total: count(), revenue: sum(ordersTable.total) })
      .from(ordersTable);

    const [pendingCount] = await db
      .select({ count: count() })
      .from(ordersTable)
      .where(eq(ordersTable.status, "pending"));

    const [productCount] = await db.select({ count: count() }).from(productsTable);
    const [categoryCount] = await db.select({ count: count() }).from(categoriesTable);
    const [quoteCount] = await db.select({ count: count() }).from(quotesTable);

    const recentOrderRows = await db
      .select()
      .from(ordersTable)
      .orderBy(ordersTable.createdAt)
      .limit(5);

    const recentOrders = await Promise.all(
      recentOrderRows.reverse().map(async (order) => {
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

    const statusGroups = await db
      .select({ status: ordersTable.status, count: count() })
      .from(ordersTable)
      .groupBy(ordersTable.status);

    res.json({
      totalOrders: Number(orderStats.total),
      totalRevenue: Number(orderStats.revenue ?? 0),
      pendingOrders: Number(pendingCount.count),
      totalProducts: Number(productCount.count),
      totalCategories: Number(categoryCount.count),
      quoteRequests: Number(quoteCount.count),
      recentOrders,
      ordersByStatus: statusGroups.map(s => ({ status: s.status, count: Number(s.count) })),
    });
  } catch (err) {
    req.log.error({ err }, "Failed to get dashboard stats");
    res.status(500).json({ error: "Failed to get dashboard stats" });
  }
});

export default router;
