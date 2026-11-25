import { asc, inArray } from "drizzle-orm";
import { db, productVariantsTable, type ProductVariant } from "@workspace/db";
import { computeOrderTax, effectiveTaxInclusion, type TaxInclusion, type VariantCommerce } from "./variant-commerce";

type Executor = Pick<typeof db, "select">;

export async function loadVariants(productIds: number[], exec: Executor = db): Promise<Map<number, ProductVariant[]>> {
  const out = new Map<number, ProductVariant[]>();
  if (!productIds.length) return out;
  const rows = await exec.select().from(productVariantsTable)
    .where(inArray(productVariantsTable.productId, [...new Set(productIds)]))
    .orderBy(asc(productVariantsTable.sortOrder), asc(productVariantsTable.id));
  for (const r of rows) out.set(r.productId, [...(out.get(r.productId) ?? []), r]);
  return out;
}

export const asVariantCommerce = (v: ProductVariant): VariantCommerce => ({ ...v });

/**
 * Display-only unit price including VAT, computed with the same rules as checkout (computeOrderTax on a
 * single line, no discount). Null when the rate is unknown or a taxable price has no treatment decision.
 */
export function unitPriceWithVat(price: string | number | null, vatRate: string | number | null, inclusion: string): number | null {
  if (price == null || vatRate == null) return null;
  const rate = Number(vatRate);
  if (rate > 0 && inclusion !== "inclusive" && inclusion !== "exclusive") return null;
  return computeOrderTax([{ subtotal: Number(price), vatRate: rate, priceTaxInclusion: inclusion as TaxInclusion }], 0).total;
}

/** Public shape: no barcode (internal identifier) and only active packs. */
export const publicVariant = (v: ProductVariant, parentInclusion = "unspecified") => ({
  id: v.id,
  packLabel: v.packLabel,
  packQuantity: v.packQuantity,
  price: v.price == null ? null : Number(v.price),
  currency: v.currency,
  salesUnit: v.salesUnit,
  available: v.availableForSale === true && v.price != null,
  vatRate: v.vatRate == null ? null : Number(v.vatRate),
  priceWithVat: unitPriceWithVat(v.price, v.vatRate, effectiveTaxInclusion({ priceTaxInclusion: parentInclusion }, v)),
});

/** Admin shape: everything, numbers normalised, barcode kept as the exact stored string. */
export const adminVariant = (v: ProductVariant) => ({
  ...v,
  price: v.price == null ? null : Number(v.price),
  vatRate: v.vatRate == null ? null : Number(v.vatRate),
  createdAt: v.createdAt.toISOString(),
});
