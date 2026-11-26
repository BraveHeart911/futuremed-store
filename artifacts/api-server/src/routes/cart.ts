import { Router } from "express";
import { db, cartItemsTable, productsTable, productVariantsTable } from "@workspace/db";
import { eq, and, isNull } from "drizzle-orm";
import {
  GetCartQueryParams,
  AddToCartBody,
  UpdateCartItemBody,
  UpdateCartItemParams,
  RemoveCartItemBody,
  RemoveCartItemParams,
} from "@workspace/api-zod";
import { loadVariants, asVariantCommerce } from "../lib/variant-data";
import { LineError, lineName, priceLine } from "../lib/variant-commerce";
import { toHalalas, toSar } from "../lib/commerce-rules";
import { findProductMedia, groupProductMedia, productMediaForResponse } from "../lib/product-media";

const router = Router();

/** Cart view priced from LIVE server data: the pack price for pack lines, the product price otherwise. */
async function buildCart(sessionId: string) {
  const items = await db
    .select({
      id: cartItemsTable.id,
      productId: cartItemsTable.productId,
      variantId: cartItemsTable.variantId,
      productName: productsTable.name,
      productSku: productsTable.sku,
      productImageUrl: productsTable.imageUrl,
      productPrice: productsTable.price,
      variantPrice: productVariantsTable.price,
      packLabel: productVariantsTable.packLabel,
      quantity: cartItemsTable.quantity,
    })
    .from(cartItemsTable)
    .innerJoin(productsTable, eq(cartItemsTable.productId, productsTable.id))
    .leftJoin(productVariantsTable, eq(cartItemsTable.variantId, productVariantsTable.id))
    .where(and(eq(cartItemsTable.sessionId, sessionId), eq(productsTable.status, "published")))
    .orderBy(cartItemsTable.id);

  // Thumbnail: the product's primary PUBLISHED image (same rule as the public product API), legacy imageUrl otherwise.
  const mediaByProduct = groupProductMedia(items.length ? await findProductMedia([...new Set(items.map(i => i.productId))], true) : []);
  const thumb = (productId: number, legacy: string | null) => {
    const imgs = productMediaForResponse(mediaByProduct.get(productId) ?? [], legacy, true).filter(m => m.type === "image");
    return (imgs.find(m => m.primary) ?? imgs[0])?.url ?? null;
  };

  const mappedItems = items.map(i => {
    const priceH = toHalalas(Number(i.variantId != null ? i.variantPrice : i.productPrice));
    return {
      id: i.id,
      productId: i.productId,
      variantId: i.variantId,
      packLabel: i.packLabel ?? null,
      productName: lineName(i.productName ?? "", i.packLabel ?? null),
      productSku: i.productSku ?? "",
      productImageUrl: thumb(i.productId, i.productImageUrl ?? null),
      price: toSar(priceH),
      quantity: i.quantity,
      subtotal: toSar(priceH * i.quantity),
    };
  });

  const total = toSar(mappedItems.reduce((sum, i) => sum + toHalalas(i.subtotal), 0));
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
    // Any client-supplied price is ignored by construction: only ids and quantity are read.
    if (!body.success || !Number.isInteger(body.data.quantity)) {
      res.status(400).json({ error: "Invalid body" });
      return;
    }
    const { sessionId, productId, quantity } = body.data;
    const variantId = body.data.variantId ?? null;

    const [product] = await db.select().from(productsTable).where(and(eq(productsTable.id, productId), eq(productsTable.status, "published")));
    if (!product) {
      res.status(404).json({ error: "Product not found" });
      return;
    }
    const variants = ((await loadVariants([productId])).get(productId) ?? []).map(asVariantCommerce);
    const lineMatch = and(eq(cartItemsTable.sessionId, sessionId), eq(cartItemsTable.productId, productId),
      variantId == null ? isNull(cartItemsTable.variantId) : eq(cartItemsTable.variantId, variantId));
    const [existing] = await db.select().from(cartItemsTable).where(lineMatch);
    const nextQuantity = (existing?.quantity ?? 0) + quantity;

    let line;
    try {
      line = priceLine({ ...product, priceTaxInclusion: product.priceTaxInclusion }, variants, variantId, nextQuantity, { deferTaxSetup: true });
    } catch (e) {
      if (e instanceof LineError) { res.status(400).json({ error: e.message, code: e.code }); return; }
      throw e;
    }
    const source = variantId == null ? product : variants.find(v => v.id === variantId)!;
    const snapshot = {
      price: String(line.price), barcode: line.barcode, packLabel: line.packLabel, packQuantity: line.packQuantity,
      currency: line.currency, vatRate: source.vatRate == null ? null : String(source.vatRate),
      salesUnit: line.salesUnit, priceTaxInclusion: line.priceTaxInclusion,
    };
    if (existing) {
      await db.update(cartItemsTable).set({ quantity: nextQuantity, ...snapshot, updatedAt: new Date() }).where(eq(cartItemsTable.id, existing.id));
    } else {
      await db.insert(cartItemsTable).values({ sessionId, productId, variantId, quantity, ...snapshot });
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
        .select({ productId: cartItemsTable.productId, variantId: cartItemsTable.variantId })
        .from(cartItemsTable)
        .where(and(eq(cartItemsTable.id, params.data.id), eq(cartItemsTable.sessionId, sessionId)));
      const [product] = row ? await db.select().from(productsTable).where(and(eq(productsTable.id, row.productId), eq(productsTable.status, "published"))) : [];
      if (!row || !product) {
        res.status(400).json({ error: "Product is unavailable in the requested quantity" });
        return;
      }
      const variants = ((await loadVariants([row.productId])).get(row.productId) ?? []).map(asVariantCommerce);
      try {
        priceLine(product, variants, row.variantId, quantity, { deferTaxSetup: true });
      } catch (e) {
        if (e instanceof LineError) { res.status(400).json({ error: e.message, code: e.code }); return; }
        throw e;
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
