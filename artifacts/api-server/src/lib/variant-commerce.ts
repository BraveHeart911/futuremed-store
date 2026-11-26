/**
 * Pure rules for pack variants and VAT snapshots (no I/O), so they can be unit tested exhaustively.
 * Money is computed in integer halalas.
 */
import { toHalalas, toSar } from "./commerce-rules";

// Smart Life uses internal text identifiers (leading zeros retained), not necessarily GTIN.
export const validBarcode = (value: string | null | undefined): boolean =>
  typeof value === "string" && /^[A-Za-z0-9][A-Za-z0-9._/-]{0,63}$/.test(value);

export type TaxInclusion = "unspecified" | "inclusive" | "exclusive";

export interface ProductCommerce {
  id: number;
  name: string;
  sku: string | null;
  status: string;
  price: string | number | null;
  barcode: string | null;
  currency: string | null;
  vatRate: string | number | null;
  salesUnit: string | null;
  packLabel: string | null;
  packQuantity: number | null;
  priceTaxInclusion: string;
  inStock: boolean | null;
  stockQty: number | null;
}

export interface VariantCommerce {
  id: number;
  productId: number;
  packLabel: string;
  packQuantity: number | null;
  barcode: string | null;
  price: string | number | null;
  currency: string | null;
  vatRate: string | number | null;
  salesUnit: string | null;
  priceTaxInclusion: string;
  active: boolean;
  availableForSale: boolean | null;
  sortOrder?: number;
}

/** A variant's own explicit treatment wins; otherwise the parent product's Admin setting applies. */
export function effectiveTaxInclusion(product: Pick<ProductCommerce, "priceTaxInclusion">, variant?: Pick<VariantCommerce, "priceTaxInclusion"> | null): TaxInclusion {
  const v = variant?.priceTaxInclusion;
  if (v === "inclusive" || v === "exclusive") return v;
  const p = product.priceTaxInclusion;
  return p === "inclusive" || p === "exclusive" ? p : "unspecified";
}

export const isSaleableVariant = (v: Pick<VariantCommerce, "active" | "availableForSale" | "price">) =>
  v.active && v.availableForSale === true && v.price != null && Number(v.price) >= 0.01;

export class LineError extends Error {
  constructor(public code: "unavailable" | "variant_required" | "variant_mismatch" | "variant_unavailable" | "invalid_price" | "tax_setup_required", message: string) {
    super(message);
  }
}

export interface LineSnapshot {
  productId: number;
  variantId: number | null;
  productName: string;
  productSku: string;
  quantity: number;
  price: number;
  subtotal: number;
  barcode: string | null;
  packLabel: string | null;
  packQuantity: number | null;
  currency: string;
  vatRate: number;
  salesUnit: string | null;
  priceTaxInclusion: TaxInclusion;
}

/** Display name for a line: the parent name plus the pack, so packs of one product are distinguishable everywhere. */
export const lineName = (name: string, packLabel: string | null) => (packLabel ? `${name} — ${packLabel}` : name);

/**
 * Builds the authoritative priced snapshot for one cart line from SERVER data only.
 * `variants` are ALL variants of the product (to know whether a selection is mandatory).
 */
export function priceLine(product: ProductCommerce, variants: VariantCommerce[], variantId: number | null, quantity: number, opts: { deferTaxSetup?: boolean } = {}): LineSnapshot {
  if (product.status !== "published") throw new LineError("unavailable", `Product ${product.id} is unavailable`);
  if (product.inStock !== true || product.stockQty == null || !Number.isInteger(product.stockQty) || !Number.isInteger(quantity) || quantity < 1 || quantity > product.stockQty)
    throw new LineError("unavailable", `Product ${product.id} is unavailable in the requested quantity`);
  const active = variants.filter(v => v.active);
  let source: { price: string | number | null; currency: string | null; vatRate: string | number | null; barcode: string | null; packLabel: string | null; packQuantity: number | null; salesUnit: string | null };
  let variant: VariantCommerce | null = null;
  if (variantId == null) {
    if (active.length) throw new LineError("variant_required", `Product ${product.id} requires a pack selection`);
    source = product;
  } else {
    variant = variants.find(v => v.id === variantId) ?? null;
    if (!variant || variant.productId !== product.id) throw new LineError("variant_mismatch", `Pack does not belong to product ${product.id}`);
    if (!isSaleableVariant(variant)) throw new LineError("variant_unavailable", `Pack ${variant.id} is unavailable`);
    source = variant;
  }
  const price = Number(source.price);
  if (!product.sku?.trim() && !validBarcode(source.barcode))
    throw new LineError("unavailable", `Product ${product.id} requires an identifier`);
  if (source.price == null || !Number.isFinite(price) || price < 0.01) throw new LineError("invalid_price", `Product ${product.id} has an invalid price`);
  if (source.currency !== "SAR") throw new LineError("invalid_price", `Product ${product.id} has no valid currency`);
  if ((source.vatRate == null || !Number.isFinite(Number(source.vatRate))) && !opts.deferTaxSetup) throw new LineError("tax_setup_required", `Tax setup required for product ${product.id}: VAT rate unknown`);
  const vatRate = Number(source.vatRate);
  const treatment = effectiveTaxInclusion(product, variant);
  // Adding to cart may defer this check so the setup error surfaces at checkout; checkout never defers.
  if (vatRate > 0 && treatment === "unspecified" && !opts.deferTaxSetup)
    throw new LineError("tax_setup_required", `Tax setup required for product ${product.id}: price tax inclusion is not configured`);
  const priceH = toHalalas(price);
  return {
    productId: product.id, variantId: variant?.id ?? null, productName: product.name, productSku: product.sku ?? "",
    quantity, price: toSar(priceH), subtotal: toSar(priceH * quantity),
    barcode: source.barcode, packLabel: source.packLabel, packQuantity: source.packQuantity,
    currency: "SAR", vatRate, salesUnit: source.salesUnit, priceTaxInclusion: treatment,
  };
}

export interface TaxedLine { vatAmount: number; net: number }
export interface TaxResult { lines: TaxedLine[]; vatTotal: number; exclusiveVat: number; includedVat: number; total: number }

/**
 * VAT on post-discount amounts. The order discount is allocated across lines in proportion to their
 * subtotal (remainder to the last line). Exclusive VAT is added to the total; inclusive VAT is extracted
 * from the price and does not change the total. Unspecified treatment with VAT > 0 is rejected upstream.
 */
export function computeOrderTax(lines: Pick<LineSnapshot, "subtotal" | "vatRate" | "priceTaxInclusion">[], discountTotal: number): TaxResult {
  const subs = lines.map(l => toHalalas(l.subtotal));
  const S = subs.reduce((a, b) => a + b, 0);
  const D = Math.min(toHalalas(discountTotal), S);
  let allocated = 0;
  let exclusive = 0, included = 0;
  const out = lines.map((l, i) => {
    const share = i === lines.length - 1 ? D - allocated : (S ? Math.floor(D * subs[i] / S) : 0);
    allocated += share;
    const net = subs[i] - share;
    let vat = 0;
    if (l.vatRate > 0) {
      if (l.priceTaxInclusion === "exclusive") { vat = Math.round(net * l.vatRate / 100); exclusive += vat; }
      else if (l.priceTaxInclusion === "inclusive") { vat = Math.round(net * l.vatRate / (100 + l.vatRate)); included += vat; }
      else throw new LineError("tax_setup_required", "Tax setup required: price tax inclusion is not configured");
    }
    return { vatAmount: toSar(vat), net: toSar(net) };
  });
  return { lines: out, vatTotal: toSar(exclusive + included), exclusiveVat: toSar(exclusive), includedVat: toSar(included), total: toSar(S - D + exclusive) };
}

/**
 * Commercial publication requirements for a product WITH variants. Parent price/barcode must stay NULL
 * (the price lives on the pack) and at least one valid saleable pack must exist.
 */
export function variantPublicationMissing(product: Pick<ProductCommerce, "price" | "barcode" | "priceTaxInclusion">, variants: VariantCommerce[]): string[] {
  const missing: string[] = [];
  const active = variants.filter(v => v.active);
  if (product.price != null) missing.push("parentPriceWithVariants");
  if (product.barcode != null) missing.push("parentBarcodeWithVariants");
  if (!active.some(isSaleableVariant)) missing.push("variantSaleable");
  for (const v of active) {
    if (v.price == null || Number(v.price) < 0.01) missing.push(`variant:${v.id}:price`);
    if (v.currency !== "SAR") missing.push(`variant:${v.id}:currency`);
    if (v.vatRate == null) missing.push(`variant:${v.id}:vatRate`);
    else if (Number(v.vatRate) > 0 && effectiveTaxInclusion(product, v) === "unspecified") missing.push("taxInclusion");
  }
  return [...new Set(missing)];
}
