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
import { loadVariants, publicVariant, unitPriceWithVat } from "../lib/variant-data";
import type { ProductVariant } from "@workspace/db";
import { protectedProductMedia } from "../lib/catalog-media";
import { purchaseMissing } from "../lib/product-publication";

/** Pack products show their lowest saleable pack price; parent price stays NULL in the database. */
type PublicRow = { sku: string | null; barcode: string | null; stockQty: number | null; inStock: boolean | null; currency: string | null; price: string | null; vatRate: string | null; priceTaxInclusion: "unspecified" | "inclusive" | "exclusive"; identityReview: string | null; productManufacturer: string | null; partNumber: string | null };
function publicPricing(r: PublicRow, variants: ProductVariant[] | undefined) {
  const active = (variants ?? []).filter(v => v.active);
  // Identity fields are public only once the identity has no open review; unknown stays null.
  const identity = { productManufacturer: r.identityReview ? null : r.productManufacturer, partNumber: r.identityReview ? null : r.partNumber };
  const tax = { priceTaxInclusion: r.priceTaxInclusion, purchasable: purchaseMissing(r, active).length === 0 };
  if (!active.length) return { ...identity, ...tax, price: r.price == null ? null : Number(r.price), vatRate: r.vatRate == null ? null : Number(r.vatRate), priceWithVat: unitPriceWithVat(r.price, r.vatRate, r.priceTaxInclusion), variants: [] as ReturnType<typeof publicVariant>[] };
  const pub = active.map(v => publicVariant(v, r.priceTaxInclusion));
  const prices = pub.filter(v => v.available && v.price != null).map(v => v.price!);
  const known = pub.filter(v => v.price != null).map(v => v.price!);
  return { ...identity, ...tax, price: known.length ? Math.min(...known) : null, vatRate: null, priceWithVat: null, variants: pub };
}
const stripInternal = <T extends PublicRow>({ barcode: _b, currency: _c, vatRate: _v, priceTaxInclusion: _t, identityReview: _i, productManufacturer: _m, partNumber: _p, ...rest }: T) => rest;

export function createProductsRouter(preview = false) {
const router = Router();
if (preview) router.use((_req, res, next) => { res.setHeader("Cache-Control", "private, no-store"); res.setHeader("Vary", "Cookie"); res.setHeader("X-Robots-Tag", "noindex, nofollow, noarchive"); next(); });

router.get("/products", async (req, res): Promise<void> => {
  try {
    const query = parseProductListQuery(req.query);
    if (!query.success) {
      res.status(400).json({ error: "Invalid query params" });
      return;
    }
    const { categoryId, search, featured, limit = 50, offset = 0 } = query.data;

    const filters: SQL[] = [eq(productsTable.status, preview ? "draft" : "published")];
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
        barcode: productsTable.barcode,
        currency: productsTable.currency,
        salesUnit: productsTable.salesUnit,
        packLabel: productsTable.packLabel,
        packQuantity: productsTable.packQuantity,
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
        vatRate: productsTable.vatRate,
        priceTaxInclusion: productsTable.priceTaxInclusion,
        identityReview: productsTable.identityReview,
        productManufacturer: productsTable.productManufacturer,
        partNumber: productsTable.partNumber,
      })
      .from(productsTable)
      .leftJoin(categoriesTable, eq(productsTable.categoryId, categoriesTable.id))
      .where(filters.length ? and(...filters) : undefined)
      .limit(limit ?? 50)
      .offset(offset ?? 0)
      .orderBy(productsTable.id);

    const media = await findProductMedia(rows.map((row) => row.id), !preview);
    const mediaByProductId = groupProductMedia(media);
    const variantsByProduct = await loadVariants(rows.map(r => r.id));
    // Verified compatibility only (same rule as the detail endpoint), so cards can show which systems a part fits.
    const compatByProduct = new Map<number, unknown[]>();
    if (rows.length) {
      const compat = await db.execute(sql`SELECT pc.product_id AS "productId", dmf.name_en AS "manufacturerEn", dmf.name_ar AS "manufacturerAr", dm.name_en AS "modelEn", dm.name_ar AS "modelAr"
        FROM product_compatibility pc JOIN device_models dm ON dm.id = pc.model_id JOIN device_manufacturers dmf ON dmf.id = dm.manufacturer_id
        WHERE pc.state = 'verified' AND pc.product_id IN (${sql.join(rows.map(r => sql`${r.id}`), sql`, `)}) ORDER BY dmf.name_en, dm.name_en`);
      for (const c of compat.rows as { productId: number }[]) {
        const { productId, ...device } = c;
        compatByProduct.set(productId, [...(compatByProduct.get(productId) ?? []), device]);
      }
    }

    res.json(rows.map(r => ({
      ...stripInternal(r),
      ...publicPricing(r, variantsByProduct.get(r.id)),
      compatibleDevices: compatByProduct.get(r.id) ?? [],
      compareAtPrice: r.compareAtPrice ? Number(r.compareAtPrice) : null,
      createdAt: r.createdAt.toISOString(),
      categoryName: r.categoryName ?? "",
      imageUrl: r.imageUrl ? `/api/catalog-media/product/${r.id}` : null,
      media: protectedProductMedia(productMediaForResponse(mediaByProductId.get(r.id) ?? [], r.imageUrl, !preview), r.id),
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
        barcode: productsTable.barcode,
        currency: productsTable.currency,
        salesUnit: productsTable.salesUnit,
        packLabel: productsTable.packLabel,
        packQuantity: productsTable.packQuantity,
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
        vatRate: productsTable.vatRate,
        priceTaxInclusion: productsTable.priceTaxInclusion,
        identityReview: productsTable.identityReview,
        productManufacturer: productsTable.productManufacturer,
        partNumber: productsTable.partNumber,
      })
      .from(productsTable)
      .leftJoin(categoriesTable, eq(productsTable.categoryId, categoriesTable.id))
      .where(and(eq(productsTable.id, params.data.id), eq(productsTable.status, preview ? "draft" : "published")));

    if (!rows.length) {
      res.status(404).json({ error: "Product not found" });
      return;
    }
    const r = rows[0];
    const media = await findProductMedia([r.id], !preview);
    const variants = (await loadVariants([r.id])).get(r.id);
    const compat = await db.execute(sql`SELECT dmf.name_en AS "manufacturerEn", dmf.name_ar AS "manufacturerAr", dm.name_en AS "modelEn", dm.name_ar AS "modelAr"
      FROM product_compatibility pc JOIN device_models dm ON dm.id = pc.model_id JOIN device_manufacturers dmf ON dmf.id = dm.manufacturer_id
      WHERE pc.product_id = ${r.id} AND pc.state = 'verified' ORDER BY dmf.name_en, dm.name_en`);
    res.json({
      ...stripInternal(r),
      ...publicPricing(r, variants),
      compatibleDevices: compat.rows,
      compareAtPrice: r.compareAtPrice ? Number(r.compareAtPrice) : null,
      createdAt: r.createdAt.toISOString(),
      categoryName: r.categoryName ?? "",
      imageUrl: r.imageUrl ? `/api/catalog-media/product/${r.id}` : null,
      media: protectedProductMedia(productMediaForResponse(media, r.imageUrl, !preview), r.id),
    });
  } catch (err) {
    req.log.error({ err }, "Failed to get product");
    res.status(500).json({ error: "Failed to get product" });
  }
});

return router;
}
export default createProductsRouter();
