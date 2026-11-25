import type { Product, ProductMedia } from "@workspace/db";
import { mediaFileIdFromUrl } from "./media-files";
import { bundledProductImages } from "./bundled-product-images";
import { effectiveTaxInclusion, variantPublicationMissing, type VariantCommerce } from "./variant-commerce";

export function imageCandidate(product: Pick<Product, "imageUrl">, media: Pick<ProductMedia, "type" | "url" | "publication">[]) {
  // A legacy image must not circumvent deliberately unpublished relational media.
  const images = media.filter(m => m.type === "image" && m.publication === "published");
  return images[0]?.url ?? (media.length === 0 ? product.imageUrl : null);
}

type PublicationProduct = Pick<Product, "nameAr" | "nameEn" | "sku" | "price" | "categoryId" | "stockQty" | "inStock" | "imageUrl">
  & Partial<Pick<Product, "barcode" | "vatRate" | "currency" | "priceTaxInclusion">>;

/**
 * Commercial rules: a product WITHOUT variants needs its own price, SAR currency and a known VAT rate.
 * A product WITH variants satisfies price/VAT through valid saleable packs and must keep parent price/barcode NULL.
 * Any VAT > 0 requires an explicit Admin tax-inclusion setting; it is never guessed.
 * Callers that do not pass `variants` (legacy unit tests) only get the original checks plus VAT checks when supplied.
 */
export function publicationMissing(
  product: PublicationProduct,
  media: Pick<ProductMedia, "type" | "url" | "publication">[],
  categoryExists = true,
  requireNames = true,
  variants?: VariantCommerce[],
) {
  const missing: string[] = [];
  if (requireNames && !product.nameAr?.trim()) missing.push("nameAr");
  if (requireNames && !product.nameEn?.trim()) missing.push("nameEn");
  if (!product.sku?.trim()) missing.push("sku");
  const hasVariants = !!variants?.some(v => v.active);
  if (hasVariants) {
    missing.push(...variantPublicationMissing({ price: product.price, barcode: product.barcode ?? null, priceTaxInclusion: product.priceTaxInclusion ?? "unspecified" }, variants!));
  } else {
    if (product.price == null || !Number.isFinite(Number(product.price)) || Number(product.price) < 0.01) missing.push("price");
    if (variants) {
      if (product.currency !== "SAR") missing.push("currency");
      if (product.vatRate == null) missing.push("vatRate");
      else if (Number(product.vatRate) > 0 && effectiveTaxInclusion({ priceTaxInclusion: product.priceTaxInclusion ?? "unspecified" }) === "unspecified") missing.push("taxInclusion");
    }
  }
  if (!product.categoryId || !categoryExists) missing.push("categoryId");
  if (product.stockQty == null || !Number.isInteger(product.stockQty) || product.stockQty < 0) missing.push("stockQty");
  if (typeof product.inStock !== "boolean") missing.push("inStock");
  if (product.inStock === true && (product.stockQty ?? 0) <= 0) missing.push("stockAvailability");
  const image = imageCandidate(product, media);
  if (!image || !isImageUrl(image)) missing.push("image");
  return missing;
}

export function isImageUrl(raw: string): boolean {
  if (bundledProductImages.has(raw) || mediaFileIdFromUrl(raw) != null) return true;
  try {
    const url = new URL(raw);
    return url.protocol === "https:" && !url.username && !url.password && (!url.port || url.port === "443");
  } catch { return false; }
}
