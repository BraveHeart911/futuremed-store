import { Router } from "express";
import { db, productsTable, categoriesTable } from "@workspace/db";
import { eq, ilike, and, or, sql, type SQL } from "drizzle-orm";
import { GetProductParams } from "@workspace/api-zod";
import {
  findProductMedia,
  groupProductMedia,
  productMediaForResponse,
} from "../lib/product-media";
import { parseProductListQuery } from "../lib/product-query";
import { loadVariants, publicVariant } from "../lib/variant-data";
import type { ProductVariant } from "@workspace/db";

/** Pack products show their lowest saleable pack price; parent price stays NULL in the database. */
function publicPricing(parentPrice: string | null, variants: ProductVariant[] | undefined) {
  const active = (variants ?? []).filter(v => v.active);
  if (!active.length) return { price: Number(parentPrice), variants: [] as ReturnType<typeof publicVariant>[] };
  const pub = active.map(publicVariant);
  const prices = pub.filter(v => v.available && v.price != null).map(v => v.price!);
  return { price: prices.length ? Math.min(...prices) : 0, variants: pub };
}

const router = Router();

router.get("/products", async (req, res): Promise<void> => {
  try {
    const query = parseProductListQuery(req.query);
    if (!query.success) {
      res.status(400).json({ error: "Invalid query params" });
      return;
    }
    const { categoryId, search, featured, limit = 50, offset = 0 } = query.data;

    const filters: SQL[] = [eq(productsTable.status, "published")];
    // Structured filters. Compatibility filters only ever match VERIFIED relations.
    const positive = (v: unknown) => (typeof v === "string" && /^[1-9][0-9]{0,8}$/.test(v) ? Number(v) : null);
    const brand = typeof req.query.brand === "string" ? req.query.brand.trim().slice(0, 100) : "";
    const deviceManufacturerId = positive(req.query.deviceManufacturerId);
    const deviceModelId = positive(req.query.deviceModelId);
    if (brand) filters.push(eq(productsTable.productManufacturer, brand));
    if (deviceModelId != null) {
      filters.push(sql`EXISTS (SELECT 1 FROM product_compatibility pc WHERE pc.product_id = ${productsTable.id} AND pc.state = 'verified' AND pc.model_id = ${deviceModelId})`);
    } else if (deviceManufacturerId != null) {
      filters.push(sql`EXISTS (SELECT 1 FROM product_compatibility pc JOIN device_models dm ON dm.id = pc.model_id WHERE pc.product_id = ${productsTable.id} AND pc.state = 'verified' AND dm.manufacturer_id = ${deviceManufacturerId})`);
    }
    if (categoryId != null) filters.push(eq(productsTable.categoryId, categoryId));
    if (featured != null) filters.push(eq(productsTable.featured, featured));
    if (search) {
      filters.push(
        or(
          ilike(productsTable.name, `%${search}%`),
          ilike(productsTable.nameAr, `%${search}%`),
          ilike(productsTable.nameEn, `%${search}%`),
          ilike(productsTable.sku, `%${search}%`),
          ilike(productsTable.partNumber, `%${search}%`),
        )!,
      );
    }

    const rows = await db
      .select({
        id: productsTable.id,
        name: productsTable.name,
        nameAr: productsTable.nameAr,
        nameEn: productsTable.nameEn,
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
      .where(filters.length ? and(...filters) : undefined)
      .limit(limit ?? 50)
      .offset(offset ?? 0)
      .orderBy(productsTable.id);

    const media = await findProductMedia(rows.map((row) => row.id), true);
    const mediaByProductId = groupProductMedia(media);
    const variantsByProduct = await loadVariants(rows.map(r => r.id));

    res.json(rows.map(r => ({
      ...r,
      ...publicPricing(r.price, variantsByProduct.get(r.id)),
      compareAtPrice: r.compareAtPrice ? Number(r.compareAtPrice) : null,
      createdAt: r.createdAt.toISOString(),
      categoryName: r.categoryName ?? "",
      media: productMediaForResponse(mediaByProductId.get(r.id) ?? [], r.imageUrl, true),
    })));
  } catch (err) {
    req.log.error({ err }, "Failed to list products");
    res.status(500).json({ error: "Failed to list products" });
  }
});

router.get("/products/:id", async (req, res): Promise<void> => {
  try {
    const params = GetProductParams.safeParse({ id: Number(req.params.id) });
    if (!params.success) {
      res.status(400).json({ error: "Invalid id" });
      return;
    }

    const rows = await db
      .select({
        id: productsTable.id,
        name: productsTable.name,
        nameAr: productsTable.nameAr,
        nameEn: productsTable.nameEn,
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
      .where(and(eq(productsTable.id, params.data.id), eq(productsTable.status, "published")));

    if (!rows.length) {
      res.status(404).json({ error: "Product not found" });
      return;
    }
    const r = rows[0];
    const media = await findProductMedia([r.id], true);
    const variants = (await loadVariants([r.id])).get(r.id);
    res.json({
      ...r,
      ...publicPricing(r.price, variants),
      compareAtPrice: r.compareAtPrice ? Number(r.compareAtPrice) : null,
      createdAt: r.createdAt.toISOString(),
      categoryName: r.categoryName ?? "",
      media: productMediaForResponse(media, r.imageUrl, true),
    });
  } catch (err) {
    req.log.error({ err }, "Failed to get product");
    res.status(500).json({ error: "Failed to get product" });
  }
});

export default router;
