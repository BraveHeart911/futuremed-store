import type { Product, ProductMedia } from "@workspace/db";
import { bundledProductImages } from "./bundled-product-images";

export function imageCandidate(product: Pick<Product, "imageUrl">, media: Pick<ProductMedia, "type" | "url" | "publication">[]) {
  // A legacy image must not circumvent deliberately unpublished relational media.
  const images = media.filter(m => m.type === "image" && m.publication === "published");
  return images[0]?.url ?? (media.length === 0 ? product.imageUrl : null);
}

export function publicationMissing(
  product: Pick<Product, "nameAr" | "nameEn" | "sku" | "price" | "categoryId" | "stockQty" | "inStock" | "imageUrl">,
  media: Pick<ProductMedia, "type" | "url" | "publication">[],
  categoryExists = true,
  requireNames = true,
) {
  const missing: string[] = [];
  if (requireNames && !product.nameAr?.trim()) missing.push("nameAr");
  if (requireNames && !product.nameEn?.trim()) missing.push("nameEn");
  if (!product.sku?.trim()) missing.push("sku");
  if (product.price == null || !Number.isFinite(Number(product.price)) || Number(product.price) < 0.01) missing.push("price");
  if (!product.categoryId || !categoryExists) missing.push("categoryId");
  if (product.stockQty == null || !Number.isInteger(product.stockQty) || product.stockQty < 0) missing.push("stockQty");
  if (typeof product.inStock !== "boolean") missing.push("inStock");
  if (product.inStock === true && (product.stockQty ?? 0) <= 0) missing.push("stockAvailability");
  const image = imageCandidate(product, media);
  if (!image || !isImageUrl(image)) missing.push("image");
  return missing;
}

export function isImageUrl(raw: string): boolean {
  if (bundledProductImages.has(raw)) return true;
  try {
    const url = new URL(raw);
    return url.protocol === "https:" && !url.username && !url.password && (!url.port || url.port === "443");
  } catch { return false; }
}
