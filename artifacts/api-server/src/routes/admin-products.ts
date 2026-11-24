import { Router } from "express";
import { and, eq, ne } from "drizzle-orm";
import { db, productsTable, productMediaTable, categoriesTable } from "@workspace/db";
import { AdminCreateProductBody, AdminUpdateProductBody } from "@workspace/api-zod";
import { findProductMedia, normalizeProductMedia, productMediaForResponse } from "../lib/product-media";
import { imageCandidate, publicationMissing } from "../lib/product-publication";
import { verifyProductImage } from "../lib/verify-product-image";
import { loadVariants, adminVariant, asVariantCommerce } from "../lib/variant-data";
import { audit } from "../lib/admin-security";

const router = Router();
class ProductError extends Error {
  constructor(message: string, public status = 422, public missingFields: string[] = []) { super(message); }
}
type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];
type Product = typeof productsTable.$inferSelect;

async function response(product: Product) {
  const media = await findProductMedia([product.id], false);
  const [category] = product.categoryId ? await db.select().from(categoriesTable).where(eq(categoriesTable.id, product.categoryId)) : [];
  const variants = (await loadVariants([product.id])).get(product.id) ?? [];
  const missingFields = publicationMissing(product, media, !!category, product.status === "draft", variants.map(asVariantCommerce));
  return {
    ...product, price: product.price == null ? null : Number(product.price),
    cost: product.cost == null ? null : Number(product.cost),
    vatRate: product.vatRate == null ? null : Number(product.vatRate),
    compareAtPrice: product.compareAtPrice == null ? null : Number(product.compareAtPrice),
    createdAt: product.createdAt.toISOString(), categoryName: category?.name ?? "",
    media: productMediaForResponse(media, product.imageUrl, false),
    variants: variants.map(adminVariant),
    missingFields, readyToPublish: missingFields.length === 0,
  };
}

function cleanText(value: string | null | undefined) { return value?.trim() || null; }

async function validate(tx: Tx, product: Product, checkImage: boolean) {
  const media = await tx.select().from(productMediaTable).where(eq(productMediaTable.productId, product.id));
  const [category] = product.categoryId ? await tx.select().from(categoriesTable).where(eq(categoriesTable.id, product.categoryId)) : [];
  const variants = (await loadVariants([product.id], tx)).get(product.id) ?? [];
  const missing = publicationMissing(product, media, !!category, product.status === "draft", variants.map(asVariantCommerce));
  if (missing.length) throw new ProductError("Complete the required product data before publishing", 422, missing);
  const duplicate = await tx.select({ id: productsTable.id }).from(productsTable)
    .where(and(eq(productsTable.sku, product.sku!), ne(productsTable.id, product.id)));
  if (duplicate.length) throw new ProductError("SKU already exists", 409, ["sku"]);
  if (checkImage) {
    try { await verifyProductImage(imageCandidate(product, media)!); }
    catch { throw new ProductError("Product image could not be verified. Use a reachable public HTTPS PNG, JPEG, WebP or GIF.", 422, ["image"]); }
  }
}

// Product routes use existing Admin access policy; no new authentication system.
router.get("/admin/products", async (req, res) => {
  try { res.json(await Promise.all((await db.select().from(productsTable).orderBy(productsTable.id)).map(response))); }
  catch (error) { req.log.error({ error }, "Failed to list products"); res.status(500).json({ error: "Failed to list products" }); }
});

router.post("/admin/products", async (req, res) => {
  const parsed = AdminCreateProductBody.safeParse(req.body);
  if (!parsed.success || !parsed.data.nameAr.trim() || !parsed.data.nameEn.trim() || req.body.status != null) {
    res.status(400).json({ error: "Arabic and English names are required; new products are always drafts" }); return;
  }
  const input = parsed.data;
  try {
    const product = await db.transaction(async tx => {
      const [created] = await tx.insert(productsTable).values({
        name: input.nameEn.trim(), nameEn: input.nameEn.trim(), nameAr: input.nameAr.trim(), status: "draft",
        sku: cleanText(input.sku), price: input.price == null ? null : String(input.price),
        barcode: cleanText(input.barcode), currency: input.currency ?? null,
        cost: input.cost == null ? null : String(input.cost),
        vatRate: input.vatRate == null ? null : String(input.vatRate),
        partNumber: cleanText(input.partNumber), productManufacturer: cleanText(input.productManufacturer),
        identityReview: cleanText(input.identityReview),
        categoryId: input.categoryId ?? null, stockQty: input.stockQty ?? null, inStock: input.inStock ?? null,
        compareAtPrice: input.compareAtPrice == null ? null : String(input.compareAtPrice),
        imageUrl: cleanText(input.imageUrl), description: input.description ?? null,
        featured: input.featured ?? false, tags: input.tags ?? null,
      }).returning();
      const media = normalizeProductMedia(input.media ?? []);
      if (media.length) await tx.insert(productMediaTable).values(media.map(m => ({ ...m, productId: created.id })));
      return created;
    });
    res.status(201).json(await response(product));
  } catch (error) { sendError(req, res, error); }
});

router.patch("/admin/products/:id", async (req, res) => {
  const parsed = AdminUpdateProductBody.safeParse(req.body);
  const id = Number(req.params.id);
  if (!parsed.success || !Number.isInteger(id) || req.body.status != null) {
    res.status(400).json({ error: "Invalid product data; use the explicit publication action" }); return;
  }
  const input = parsed.data;
  try {
    const product = await db.transaction(async tx => {
      const [current] = await tx.select().from(productsTable).where(eq(productsTable.id, id)).for("update");
      if (!current) throw new ProductError("Product not found", 404);
      const changes: Partial<typeof productsTable.$inferInsert> = {};
      for (const key of ["nameAr", "nameEn", "sku", "imageUrl", "barcode", "currency", "partNumber", "productManufacturer", "identityReview"] as const)
        if (input[key] !== undefined) changes[key] = cleanText(input[key]);
      for (const key of ["description", "categoryId", "stockQty", "inStock", "featured", "tags"] as const)
        if (input[key] !== undefined) Object.assign(changes, { [key]: input[key] });
      for (const key of ["price", "compareAtPrice", "cost", "vatRate"] as const)
        if (input[key] !== undefined) changes[key] = input[key] == null ? null : String(input[key]);
      if (input.priceTaxInclusion !== undefined) changes.priceTaxInclusion = input.priceTaxInclusion;
      // Pack products keep price/barcode on the variants only, so the parent never carries a second price.
      const hasVariants = ((await loadVariants([id], tx)).get(id) ?? []).some(v => v.active);
      if (hasVariants && ((changes.price ?? null) !== null || (changes.barcode ?? null) !== null))
        throw new ProductError("This product is sold in packs; price and barcode belong to its variants", 422, ["parentPriceWithVariants"]);
      if (input.nameEn?.trim()) changes.name = input.nameEn.trim();
      else if (input.name !== undefined && input.name.trim()) changes.name = input.name.trim();
      let updated = current;
      if (Object.keys(changes).length) [updated] = await tx.update(productsTable).set(changes).where(eq(productsTable.id, id)).returning();
      if (input.media !== undefined) {
        await tx.delete(productMediaTable).where(eq(productMediaTable.productId, id));
        const media = normalizeProductMedia(input.media);
        if (media.length) await tx.insert(productMediaTable).values(media.map(m => ({ ...m, productId: id })));
      }
      // Editing a published product cannot silently make it incomplete.
      if (current.status === "published") await validate(tx, updated, input.media !== undefined || input.imageUrl !== undefined);
      return updated;
    });
    if (input.priceTaxInclusion !== undefined) await audit(`tax-inclusion-${input.priceTaxInclusion}`, `product:${id}`, "changed", (res.locals.adminSession?.slot as number | undefined) ?? null);
    res.json(await response(product));
  } catch (error) { sendError(req, res, error); }
});

router.post("/admin/products/:id/publish", async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) throw new ProductError("Invalid id", 400);
    const product = await db.transaction(async tx => {
      const [current] = await tx.select().from(productsTable).where(eq(productsTable.id, id)).for("update");
      if (!current) throw new ProductError("Product not found", 404);
      if (current.status === "published") return current;
      await validate(tx, current, true);
      const [published] = await tx.update(productsTable).set({ status: "published" }).where(eq(productsTable.id, id)).returning();
      return published;
    });
    res.json(await response(product));
  } catch (error) { sendError(req, res, error); }
});

router.post("/admin/products/:id/unpublish", async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) throw new ProductError("Invalid id", 400);
    const [product] = await db.update(productsTable).set({ status: "draft" }).where(eq(productsTable.id, id)).returning();
    if (!product) throw new ProductError("Product not found", 404);
    res.json(await response(product));
  } catch (error) { sendError(req, res, error); }
});

router.delete("/admin/products/:id", async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) throw new ProductError("Invalid id", 400);
    await db.delete(productsTable).where(eq(productsTable.id, id));
    res.status(204).send();
  } catch (error) { sendError(req, res, error); }
});

function sendError(req: import("express").Request, res: import("express").Response, error: unknown) {
  if (error instanceof ProductError) { res.status(error.status).json({ error: error.message, missingFields: error.missingFields }); return; }
  const code = (error as { code?: string; cause?: { code?: string } })?.cause?.code ?? (error as { code?: string })?.code;
  if (code === "23505") { res.status(409).json({ error: "رمز SKU أو الباركود مستخدم / SKU or barcode already exists" }); return; }
  req.log.error({ error }, "Product change failed");
  res.status(500).json({ error: "Product change failed" });
}
export default router;
