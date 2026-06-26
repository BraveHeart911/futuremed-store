import { Router } from "express";
import { db, productsTable, categoriesTable, ordersTable, orderItemsTable, quotesTable } from "@workspace/db";
import { eq } from "drizzle-orm";
import {
  AdminCreateProductBody,
  AdminUpdateProductBody,
  AdminUpdateProductParams,
  AdminDeleteProductParams,
  AdminUpdateOrderBody,
  AdminUpdateOrderParams,
} from "@workspace/api-zod";

const router = Router();

// --- Products ---
router.get("/admin/products", async (req, res): Promise<void> => {
  try {
    const rows = await db
      .select({
        id: productsTable.id,
        name: productsTable.name,
        sku: productsTable.sku,
        description: productsTable.description,
        price: productsTable.price,
        compareAtPrice: productsTable.compareAtPrice,
        categoryId: productsTable.categoryId,
        categoryName: categoriesTable.name,
        imageUrl: productsTable.imageUrl,
        inStock: productsTable.inStock,
        stockQty: productsTable.stockQty,
        featured: productsTable.featured,
        tags: productsTable.tags,
        createdAt: productsTable.createdAt,
      })
      .from(productsTable)
      .leftJoin(categoriesTable, eq(productsTable.categoryId, categoriesTable.id))
      .orderBy(productsTable.id);

    res.json(rows.map(r => ({
      ...r,
      price: Number(r.price),
      compareAtPrice: r.compareAtPrice ? Number(r.compareAtPrice) : null,
      createdAt: r.createdAt.toISOString(),
      categoryName: r.categoryName ?? "",
    })));
  } catch (err) {
    req.log.error({ err }, "Failed to list admin products");
    res.status(500).json({ error: "Failed to list products" });
  }
});

router.post("/admin/products", async (req, res): Promise<void> => {
  try {
    const body = AdminCreateProductBody.safeParse(req.body);
    if (!body.success) {
      res.status(400).json({ error: "Invalid product data" });
      return;
    }

    const [product] = await db.insert(productsTable).values({
      name: body.data.name,
      sku: body.data.sku,
      description: body.data.description ?? null,
      price: String(body.data.price),
      compareAtPrice: body.data.compareAtPrice ? String(body.data.compareAtPrice) : null,
      categoryId: body.data.categoryId,
      imageUrl: body.data.imageUrl ?? null,
      inStock: body.data.inStock ?? true,
      stockQty: body.data.stockQty ?? 0,
      featured: body.data.featured ?? false,
      tags: body.data.tags ?? null,
    }).returning();

    const [cat] = await db.select().from(categoriesTable).where(eq(categoriesTable.id, product.categoryId));
    res.status(201).json({
      ...product,
      price: Number(product.price),
      compareAtPrice: product.compareAtPrice ? Number(product.compareAtPrice) : null,
      createdAt: product.createdAt.toISOString(),
      categoryName: cat?.name ?? "",
    });
  } catch (err) {
    req.log.error({ err }, "Failed to create product");
    res.status(500).json({ error: "Failed to create product" });
  }
});

router.patch("/admin/products/:id", async (req, res): Promise<void> => {
  try {
    const params = AdminUpdateProductParams.safeParse({ id: Number(req.params.id) });
    const body = AdminUpdateProductBody.safeParse(req.body);
    if (!params.success || !body.success) {
      res.status(400).json({ error: "Invalid request" });
      return;
    }

    const updates: Record<string, unknown> = {};
    if (body.data.name !== undefined) updates.name = body.data.name;
    if (body.data.sku !== undefined) updates.sku = body.data.sku;
    if (body.data.description !== undefined) updates.description = body.data.description;
    if (body.data.price !== undefined) updates.price = String(body.data.price);
    if (body.data.compareAtPrice !== undefined) updates.compareAtPrice = body.data.compareAtPrice ? String(body.data.compareAtPrice) : null;
    if (body.data.categoryId !== undefined) updates.categoryId = body.data.categoryId;
    if (body.data.imageUrl !== undefined) updates.imageUrl = body.data.imageUrl;
    if (body.data.inStock !== undefined) updates.inStock = body.data.inStock;
    if (body.data.stockQty !== undefined) updates.stockQty = body.data.stockQty;
    if (body.data.featured !== undefined) updates.featured = body.data.featured;
    if (body.data.tags !== undefined) updates.tags = body.data.tags;

    const [product] = await db.update(productsTable).set(updates).where(eq(productsTable.id, params.data.id)).returning();
    if (!product) {
      res.status(404).json({ error: "Product not found" });
      return;
    }

    const [cat] = await db.select().from(categoriesTable).where(eq(categoriesTable.id, product.categoryId));
    res.json({
      ...product,
      price: Number(product.price),
      compareAtPrice: product.compareAtPrice ? Number(product.compareAtPrice) : null,
      createdAt: product.createdAt.toISOString(),
      categoryName: cat?.name ?? "",
    });
  } catch (err) {
    req.log.error({ err }, "Failed to update product");
    res.status(500).json({ error: "Failed to update product" });
  }
});

router.delete("/admin/products/:id", async (req, res): Promise<void> => {
  try {
    const params = AdminDeleteProductParams.safeParse({ id: Number(req.params.id) });
    if (!params.success) {
      res.status(400).json({ error: "Invalid id" });
      return;
    }
    await db.delete(productsTable).where(eq(productsTable.id, params.data.id));
    res.status(204).send();
  } catch (err) {
    req.log.error({ err }, "Failed to delete product");
    res.status(500).json({ error: "Failed to delete product" });
  }
});

// --- Orders ---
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

    const items = await db.select().from(orderItemsTable).where(eq(orderItemsTable.orderId, order.id));
    res.json({
      ...order,
      total: Number(order.total),
      createdAt: order.createdAt.toISOString(),
      items: items.map(i => ({
        ...i,
        price: Number(i.price),
        subtotal: Number(i.subtotal),
      })),
    });
  } catch (err) {
    req.log.error({ err }, "Failed to update order");
    res.status(500).json({ error: "Failed to update order" });
  }
});

// --- Quotes ---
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
