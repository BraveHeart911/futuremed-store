import express, { Router } from "express";
import { and, desc, eq, ne, sql } from "drizzle-orm";
import { db, productsTable, productMediaTable, categoriesTable, productVariantsTable, priceHistoryTable, mediaFilesTable, superAdminsTable } from "@workspace/db";
import { AdminCreateProductBody, AdminUpdateProductBody, AdminSetProductPriceBody, AdminSetVariantPriceBody } from "@workspace/api-zod";
import { MAX_MODEL_BYTES, MEDIA_FILE_PREFIX, MediaFileError, mediaFileUrl, validateUpload } from "../lib/media-files";
import { findProductMedia, normalizeProductMedia, productMediaForResponse } from "../lib/product-media";
import { imageCandidate, publicationMissing, purchaseMissing } from "../lib/product-publication";
import { validBarcode } from "../lib/variant-commerce";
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
    purchaseMissingFields: purchaseMissing(product, variants.map(asVariantCommerce)),
    readyToPurchase: purchaseMissing(product, variants.map(asVariantCommerce)).length === 0,
  };
}

function cleanText(value: string | null | undefined) { return value?.trim() || null; }

async function validateBarcode(tx: Tx, product: Product) {
  if (product.barcode == null) return;
  if (!validBarcode(product.barcode)) throw new ProductError("Use a valid Smart Life text barcode (1–64 letters/digits or . _ / -)", 422, ["barcode"]);
  // Serialize identifier checks without changing the database schema or existing mappings.
  await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtextextended(${"catalog-barcode:" + product.barcode}, 0))`);
  const duplicate = await tx.execute(sql`SELECT id FROM products WHERE barcode=${product.barcode} AND id<>${product.id}
    UNION ALL SELECT id FROM product_variants WHERE barcode=${product.barcode} LIMIT 1`);
  if (duplicate.rows.length) throw new ProductError("Barcode already exists", 409, ["barcode"]);
}

async function validate(tx: Tx, product: Product, checkImage: boolean) {
  const media = await tx.select().from(productMediaTable).where(eq(productMediaTable.productId, product.id));
  const [category] = product.categoryId ? await tx.select().from(categoriesTable).where(eq(categoriesTable.id, product.categoryId)) : [];
  const variants = (await loadVariants([product.id], tx)).get(product.id) ?? [];
  const missing = publicationMissing(product, media, !!category, product.status === "draft", variants.map(asVariantCommerce));
  if (missing.length) throw new ProductError("Complete the required product data before publishing", 422, missing);
  await validateBarcode(tx, product);
  if (product.sku) {
    const duplicate = await tx.select({ id: productsTable.id }).from(productsTable)
      .where(and(eq(productsTable.sku, product.sku), ne(productsTable.id, product.id)));
    if (duplicate.length) throw new ProductError("SKU already exists", 409, ["sku"]);
  }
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
        salesUnit: cleanText(input.salesUnit), packLabel: cleanText(input.packLabel), packQuantity: input.packQuantity ?? null,
        categoryId: input.categoryId ?? null, stockQty: input.stockQty ?? null, inStock: input.inStock ?? null,
        compareAtPrice: input.compareAtPrice == null ? null : String(input.compareAtPrice),
        imageUrl: cleanText(input.imageUrl), description: input.description ?? null,
        featured: input.featured ?? false, tags: input.tags ?? null,
      }).returning();
      const media = normalizeProductMedia(input.media ?? []);
      if (media.length) await tx.insert(productMediaTable).values(media.map(m => ({ ...m, productId: created.id })));
      await validateBarcode(tx, created);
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
      for (const key of ["nameAr", "nameEn", "sku", "imageUrl", "barcode", "currency", "partNumber", "productManufacturer", "identityReview", "salesUnit", "packLabel"] as const)
        if (input[key] !== undefined) changes[key] = cleanText(input[key]);
      for (const key of ["description", "categoryId", "stockQty", "inStock", "featured", "tags", "packQuantity"] as const)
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
      await validateBarcode(tx, updated);
      if (changes.price !== undefined && (current.price ?? null) !== (updated.price ?? null))
        await tx.insert(priceHistoryTable).values({ productId: id, oldPrice: current.price, newPrice: updated.price, currency: updated.currency, adminSlot: slotOf(res), note: "product form" });
      if (input.media !== undefined) {
        await tx.delete(productMediaTable).where(eq(productMediaTable.productId, id));
        const media = normalizeProductMedia(input.media);
        if (media.length) await tx.insert(productMediaTable).values(media.map(m => ({ ...m, productId: id })));
        await deleteOrphanFiles(tx);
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
      if (current.status === "archived") throw new ProductError("Restore the archived product to draft before publishing", 409);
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
    await db.transaction(async tx => { await tx.delete(productsTable).where(eq(productsTable.id, id)); await deleteOrphanFiles(tx); });
    res.status(204).send();
  } catch (error) { sendError(req, res, error); }
});

const slotOf = (res: import("express").Response) => (res.locals.adminSession?.slot as number | undefined) ?? null;
const idParam = (v: unknown) => { const id = Number(v); if (!Number.isInteger(id) || id < 1) throw new ProductError("Invalid id", 400); return id; };

/** Uploaded files no longer referenced by any product media row are removed with the reference. */
async function deleteOrphanFiles(tx: Tx) {
  await tx.execute(sql`DELETE FROM media_files f WHERE NOT EXISTS (
    SELECT 1 FROM product_media m WHERE m.url = ${MEDIA_FILE_PREFIX} || f.id::text OR m.poster = ${MEDIA_FILE_PREFIX} || f.id::text)`);
}

// Archive keeps the product, its media, variants and history; it simply leaves every public and preview surface.
router.post("/admin/products/:id/archive", async (req, res) => {
  try {
    const id = idParam(req.params.id);
    const [product] = await db.update(productsTable).set({ status: "archived" }).where(eq(productsTable.id, id)).returning();
    if (!product) throw new ProductError("Product not found", 404);
    await audit("product-archive", `product:${id}`, "archived", slotOf(res));
    res.json(await response(product));
  } catch (error) { sendError(req, res, error); }
});

router.post("/admin/products/:id/restore", async (req, res) => {
  try {
    const id = idParam(req.params.id);
    const [product] = await db.update(productsTable).set({ status: "draft" })
      .where(and(eq(productsTable.id, id), eq(productsTable.status, "archived"))).returning();
    if (!product) throw new ProductError("Archived product not found", 404);
    await audit("product-restore", `product:${id}`, "draft", slotOf(res));
    res.json(await response(product));
  } catch (error) { sendError(req, res, error); }
});

const money = (n: number | null) => (n == null ? null : n.toFixed(2));

/** Manual price override. Prices entered by admins are VAT-exclusive; the VAT rate itself is never touched. */
router.patch("/admin/products/:id/price", async (req, res) => {
  const parsed = AdminSetProductPriceBody.safeParse(req.body);
  try {
    const id = idParam(req.params.id);
    if (!parsed.success) throw new ProductError("Enter a valid price (0 or more) or clear it", 400, ["price"]);
    const product = await db.transaction(async tx => {
      const [current] = await tx.select().from(productsTable).where(eq(productsTable.id, id)).for("update");
      if (!current) throw new ProductError("Product not found", 404);
      if (((await loadVariants([id], tx)).get(id) ?? []).some(v => v.active))
        throw new ProductError("This product is sold in packs; edit the pack price instead", 422, ["parentPriceWithVariants"]);
      const newPrice = money(parsed.data.price);
      if ((current.price ?? null) === newPrice) return current;
      const [updated] = await tx.update(productsTable).set({
        price: newPrice,
        currency: newPrice == null ? current.currency : current.currency ?? "SAR",
        priceTaxInclusion: newPrice != null && current.priceTaxInclusion === "unspecified" ? "exclusive" : current.priceTaxInclusion,
      }).where(eq(productsTable.id, id)).returning();
      await tx.insert(priceHistoryTable).values({ productId: id, oldPrice: current.price, newPrice, currency: updated.currency, adminSlot: slotOf(res), note: parsed.data.note?.trim() || null });
      if (current.status === "published") await validate(tx, updated, false);
      return updated;
    });
    await audit("price-change", `product:${id}`, "changed", slotOf(res));
    res.json(await response(product));
  } catch (error) { sendError(req, res, error); }
});

router.patch("/admin/variants/:id/price", async (req, res) => {
  const parsed = AdminSetVariantPriceBody.safeParse(req.body);
  try {
    const id = idParam(req.params.id);
    if (!parsed.success) throw new ProductError("Enter a valid price (0 or more) or clear it", 400, ["price"]);
    const product = await db.transaction(async tx => {
      const [variant] = await tx.select().from(productVariantsTable).where(eq(productVariantsTable.id, id)).for("update");
      if (!variant) throw new ProductError("Pack not found", 404);
      const [parent] = await tx.select().from(productsTable).where(eq(productsTable.id, variant.productId)).for("update");
      const newPrice = money(parsed.data.price);
      if ((variant.price ?? null) !== newPrice) {
        const [updated] = await tx.update(productVariantsTable).set({
          price: newPrice,
          currency: newPrice == null ? variant.currency : variant.currency ?? "SAR",
          priceTaxInclusion: newPrice != null && variant.priceTaxInclusion === "unspecified" ? "exclusive" : variant.priceTaxInclusion,
        }).where(eq(productVariantsTable.id, id)).returning();
        await tx.insert(priceHistoryTable).values({ productId: parent.id, variantId: id, oldPrice: variant.price, newPrice, currency: updated.currency, adminSlot: slotOf(res), note: parsed.data.note?.trim() || null });
        if (parent.status === "published") await validate(tx, parent, false);
      }
      return parent;
    });
    await audit("price-change", `variant:${id}`, "changed", slotOf(res));
    res.json(await response(product));
  } catch (error) { sendError(req, res, error); }
});

router.get("/admin/products/:id/price-history", async (req, res) => {
  try {
    const id = idParam(req.params.id);
    const rows = await db.select({ h: priceHistoryTable, packLabel: productVariantsTable.packLabel, adminEmail: superAdminsTable.email })
      .from(priceHistoryTable)
      .leftJoin(productVariantsTable, eq(productVariantsTable.id, priceHistoryTable.variantId))
      .leftJoin(superAdminsTable, eq(superAdminsTable.slot, priceHistoryTable.adminSlot))
      .where(eq(priceHistoryTable.productId, id)).orderBy(desc(priceHistoryTable.createdAt), desc(priceHistoryTable.id));
    res.json(rows.map(({ h, packLabel, adminEmail }) => ({
      ...h, packLabel: packLabel ?? null, adminEmail: adminEmail?.trim().toLowerCase() ?? null,
      oldPrice: h.oldPrice == null ? null : Number(h.oldPrice), newPrice: h.newPrice == null ? null : Number(h.newPrice),
      createdAt: h.createdAt.toISOString(),
    })));
  } catch (error) { sendError(req, res, error); }
});

/**
 * One file per request (raw bytes). Images are appended to the gallery; a GLB replaces the product's previous model.
 * New uploads are always draft media: only admins can load them until the product and media are published.
 */
router.post("/admin/products/:id/media-files", express.raw({ type: "application/octet-stream", limit: MAX_MODEL_BYTES }), async (req, res) => {
  try {
    const id = idParam(req.params.id);
    if (!Buffer.isBuffer(req.body)) throw new MediaFileError("Send the file as application/octet-stream", 415);
    const file = validateUpload(req.body);
    const name = typeof req.query.filename === "string" ? req.query.filename.replace(/[^\p{L}\p{N} ._()-]/gu, "").slice(0, 120) || null : null;
    const product = await db.transaction(async tx => {
      const [current] = await tx.select().from(productsTable).where(eq(productsTable.id, id)).for("update");
      if (!current) throw new ProductError("Product not found", 404);
      const [stored] = await tx.insert(mediaFilesTable).values({ ...file, originalName: name, data: req.body as Buffer, adminSlot: slotOf(res) }).returning({ id: mediaFilesTable.id });
      const media = await tx.select().from(productMediaTable).where(eq(productMediaTable.productId, id));
      if (media.length === 0 && current.imageUrl) // keep the legacy single image as the first gallery entry
        await tx.insert(productMediaTable).values({ productId: id, type: "image", url: current.imageUrl, order: 0, primary: true, publication: "published" });
      if (file.kind === "model")
        await tx.delete(productMediaTable).where(and(eq(productMediaTable.productId, id), eq(productMediaTable.type, "model")));
      const order = media.reduce((m, x) => Math.max(m, x.order + 1), media.length === 0 && current.imageUrl ? 1 : 0);
      const hasImage = media.some(m => m.type === "image") || (media.length === 0 && !!current.imageUrl);
      await tx.insert(productMediaTable).values({
        productId: id, type: file.kind, url: mediaFileUrl(stored.id), order,
        primary: file.kind === "image" && !hasImage, alt: name, publication: "draft",
      });
      // only after the new row exists, so the file just stored is never treated as an orphan
      if (file.kind === "model") await deleteOrphanFiles(tx);
      return current;
    });
    await audit("media-upload", `product:${id}`, file.kind, slotOf(res));
    res.status(201).json(await response(product));
  } catch (error) {
    if (error instanceof MediaFileError) { res.status(error.status).json({ error: error.message }); return; }
    if ((error as { type?: string })?.type === "entity.too.large") { res.status(413).json({ error: "File exceeds 20 MB" }); return; }
    sendError(req, res, error);
  }
});

function sendError(req: import("express").Request, res: import("express").Response, error: unknown) {
  if (error instanceof ProductError) { res.status(error.status).json({ error: error.message, missingFields: error.missingFields }); return; }
  const code = (error as { code?: string; cause?: { code?: string } })?.cause?.code ?? (error as { code?: string })?.code;
  if (code === "23505") { res.status(409).json({ error: "رمز SKU أو الباركود مستخدم / SKU or barcode already exists" }); return; }
  req.log.error({ error }, "Product change failed");
  res.status(500).json({ error: "Product change failed" });
}
export default router;
