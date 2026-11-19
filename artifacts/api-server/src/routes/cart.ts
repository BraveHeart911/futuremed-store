import { Router } from "express";
import { db, cartItemsTable, productsTable } from "@workspace/db";
import { eq, and } from "drizzle-orm";
import {
  GetCartQueryParams,
  AddToCartBody,
  UpdateCartItemBody,
  UpdateCartItemParams,
  RemoveCartItemBody,
  RemoveCartItemParams,
} from "@workspace/api-zod";

const router = Router();

async function buildCart(sessionId: string) {
  const items = await db
    .select({
      id: cartItemsTable.id,
      productId: cartItemsTable.productId,
      productName: productsTable.name,
      productSku: productsTable.sku,
      productImageUrl: productsTable.imageUrl,
      price: productsTable.price,
      quantity: cartItemsTable.quantity,
    })
    .from(cartItemsTable)
    .leftJoin(productsTable, eq(cartItemsTable.productId, productsTable.id))
    .where(and(eq(cartItemsTable.sessionId, sessionId), eq(productsTable.status, "published")));

  const mappedItems = items.map(i => ({
    id: i.id,
    productId: i.productId,
    productName: i.productName ?? "",
    productSku: i.productSku ?? "",
    productImageUrl: i.productImageUrl ?? null,
    price: Number(i.price),
    quantity: i.quantity,
    subtotal: Number(i.price) * i.quantity,
  }));

  const total = mappedItems.reduce((sum, i) => sum + i.subtotal, 0);
  const itemCount = mappedItems.reduce((sum, i) => sum + i.quantity, 0);

  return { sessionId, items: mappedItems, total, itemCount };
}

router.get("/cart", async (req, res): Promise<void> => {
  try {
    const q = GetCartQueryParams.safeParse(req.query);
    if (!q.success) {
      res.status(400).json({ error: "sessionId required" });
      return;
    }
    res.json(await buildCart(q.data.sessionId));
  } catch (err) {
    req.log.error({ err }, "Failed to get cart");
    res.status(500).json({ error: "Failed to get cart" });
  }
});

router.post("/cart/items", async (req, res): Promise<void> => {
  try {
    const body = AddToCartBody.safeParse(req.body);
    if (!body.success) {
      res.status(400).json({ error: "Invalid body" });
      return;
    }
    const { sessionId, productId, quantity } = body.data;

    const product = await db.select().from(productsTable).where(and(eq(productsTable.id, productId), eq(productsTable.status, "published")));
    if (!product.length) {
      res.status(404).json({ error: "Product not found" });
      return;
    }
    if (!product[0].inStock || product[0].stockQty == null || product[0].price == null || quantity < 1 || quantity > product[0].stockQty) {
      res.status(400).json({ error: "Product is unavailable in the requested quantity" });
      return;
    }

    const existing = await db
      .select()
      .from(cartItemsTable)
      .where(and(eq(cartItemsTable.sessionId, sessionId), eq(cartItemsTable.productId, productId)));

    if (existing.length) {
      const nextQuantity = existing[0].quantity + quantity;
      if (nextQuantity > product[0].stockQty) {
        res.status(400).json({ error: "Requested quantity exceeds available stock" });
        return;
      }
      await db
        .update(cartItemsTable)
        .set({ quantity: nextQuantity, price: product[0].price, updatedAt: new Date() })
        .where(eq(cartItemsTable.id, existing[0].id));
    } else {
      await db.insert(cartItemsTable).values({
        sessionId,
        productId,
        quantity,
        price: product[0].price,
      });
    }

    res.status(201).json(await buildCart(sessionId));
  } catch (err) {
    req.log.error({ err }, "Failed to add to cart");
    res.status(500).json({ error: "Failed to add to cart" });
  }
});

router.patch("/cart/items/:id", async (req, res): Promise<void> => {
  try {
    const params = UpdateCartItemParams.safeParse({ id: Number(req.params.id) });
    const body = UpdateCartItemBody.safeParse(req.body);
    if (!params.success || !body.success) {
      res.status(400).json({ error: "Invalid request" });
      return;
    }

    const { quantity, sessionId } = body.data;
    if (quantity <= 0) {
      await db.delete(cartItemsTable).where(and(eq(cartItemsTable.id, params.data.id), eq(cartItemsTable.sessionId, sessionId)));
    } else {
      const [row] = await db
        .select({ productId: cartItemsTable.productId, inStock: productsTable.inStock, stockQty: productsTable.stockQty, price: productsTable.price })
        .from(cartItemsTable)
        .innerJoin(productsTable, eq(cartItemsTable.productId, productsTable.id))
        .where(and(eq(cartItemsTable.id, params.data.id), eq(cartItemsTable.sessionId, sessionId), eq(productsTable.status, "published")));
      if (!row || !row.inStock || row.stockQty == null || quantity > row.stockQty) {
        res.status(400).json({ error: "Product is unavailable in the requested quantity" });
        return;
      }
      await db.update(cartItemsTable).set({ quantity, updatedAt: new Date() }).where(and(eq(cartItemsTable.id, params.data.id), eq(cartItemsTable.sessionId, sessionId)));
    }

    res.json(await buildCart(sessionId));
  } catch (err) {
    req.log.error({ err }, "Failed to update cart item");
    res.status(500).json({ error: "Failed to update cart item" });
  }
});

router.delete("/cart/items/:id", async (req, res): Promise<void> => {
  try {
    const params = RemoveCartItemParams.safeParse({ id: Number(req.params.id) });
    const body = RemoveCartItemBody.safeParse(req.body);
    if (!params.success || !body.success) {
      res.status(400).json({ error: "Invalid request" });
      return;
    }

    await db.delete(cartItemsTable).where(and(eq(cartItemsTable.id, params.data.id), eq(cartItemsTable.sessionId, body.data.sessionId)));
    res.json(await buildCart(body.data.sessionId));
  } catch (err) {
    req.log.error({ err }, "Failed to remove cart item");
    res.status(500).json({ error: "Failed to remove cart item" });
  }
});

export default router;
