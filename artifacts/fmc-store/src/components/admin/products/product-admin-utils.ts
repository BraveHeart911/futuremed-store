import type { QueryClient } from "@tanstack/react-query";
import {
  getAdminListProductsQueryKey,
  getAdminListOffersQueryKey,
  getListActiveOffersQueryKey,
  getListCategoriesQueryKey,
} from "@workspace/api-client-react";
import type { AdminProduct, ProductMedia } from "@workspace/api-client-react";

type Lang = "ar" | "en" | string;

const MISSING_LABELS: Record<string, { ar: string; en: string }> = {
  nameAr: { ar: "الاسم العربي", en: "Arabic name" },
  nameEn: { ar: "الاسم الإنجليزي", en: "English name" },
  sku: { ar: "رمز SKU", en: "SKU" },
  identifier: { ar: "SKU أو باركود صالح وفريد للمنتج/العبوات", en: "SKU or valid unique product/pack barcode" },
  barcode: { ar: "باركود صالح وفريد", en: "Valid unique barcode" },
  outOfStock: { ar: "غير متاح للبيع حاليًا", en: "Currently unavailable for sale" },
  price: { ar: "السعر", en: "Price" },
  categoryId: { ar: "الفئة", en: "Category" },
  stockQty: { ar: "كمية المخزون", en: "Stock quantity" },
  inStock: { ar: "حالة التوفر", en: "In-stock status" },
  image: { ar: "صورة منشورة صالحة", en: "Valid published image" },
  stockAvailability: { ar: "توافق الكمية مع التوفر", en: "Stock vs availability consistency" },
  currency: { ar: "العملة", en: "Currency" },
  vatRate: { ar: "نسبة الضريبة", en: "VAT rate" },
  taxInclusion: { ar: "تحديد شمول السعر للضريبة", en: "Price tax inclusion setting" },
  variantSaleable: { ar: "عبوة قابلة للبيع", en: "A saleable pack" },
  parentPriceWithVariants: { ar: "سعر على المنتج الأب رغم وجود عبوات", en: "Parent price set despite packs" },
  parentBarcodeWithVariants: { ar: "باركود على المنتج الأب رغم وجود عبوات", en: "Parent barcode set despite packs" },
};

export function missingLabel(key: string, lang: Lang): string {
  const pack = /^variant:(\d+):(\w+)$/.exec(key);
  if (pack) return `${lang === "ar" ? "عبوة" : "Pack"} #${pack[1]}: ${missingLabel(pack[2], lang)}`;
  const l = MISSING_LABELS[key];
  if (!l) return key;
  return lang === "ar" ? l.ar : l.en;
}

export const TOTAL_CHECKS = 5;

export function completeness(p: AdminProduct): number {
  const missing = new Set(p.missingFields ?? []).size;
  return Math.max(0, Math.round(((TOTAL_CHECKS - Math.min(missing, TOTAL_CHECKS)) / TOTAL_CHECKS) * 100));
}

/** Display name: bilingual if present, otherwise original legacy name. Never invents a translation. */
export function displayName(p: Pick<AdminProduct, "name" | "nameAr" | "nameEn">, lang: Lang): string {
  const preferred = lang === "ar" ? p.nameAr : p.nameEn;
  return (preferred && preferred.trim()) || p.name;
}

export function sortedMedia(media: ProductMedia[] | undefined): ProductMedia[] {
  return [...(media ?? [])].sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
}

export function adminPrimaryImage(p: AdminProduct): string | null {
  const imgs = sortedMedia(p.media).filter((m) => m.type === "image" && m.publication === "published");
  const primary = imgs.find((m) => m.primary) ?? imgs[0];
  return primary?.url ?? p.imageUrl ?? null;
}

export function invalidateProductData(qc: QueryClient) {
  qc.invalidateQueries({ queryKey: getAdminListProductsQueryKey() });
  qc.invalidateQueries({
    predicate: (q) => typeof q.queryKey[0] === "string" && (q.queryKey[0] as string).startsWith("/api/products"),
  });
  qc.invalidateQueries({ queryKey: getAdminListOffersQueryKey() });
  qc.invalidateQueries({ queryKey: getListActiveOffersQueryKey() });
  qc.invalidateQueries({ queryKey: getListCategoriesQueryKey() });
}

export interface ServerProblem {
  message: string;
  missingFields: string[];
}

export function parseServerError(err: unknown): ServerProblem {
  const e = err as { data?: unknown; message?: string; status?: number } | null;
  const data = (e?.data ?? null) as { error?: unknown; missingFields?: unknown } | null;
  const missing = Array.isArray(data?.missingFields) ? (data!.missingFields as unknown[]).map(String) : [];
  const message =
    (typeof data?.error === "string" && data.error) || e?.message || "Request failed";
  return { message, missingFields: missing };
}
