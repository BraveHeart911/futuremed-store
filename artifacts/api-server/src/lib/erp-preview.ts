/**
 * Builds a SmartLife ERP order payload for DRY-RUN preview only. Nothing is ever sent: the adapter has no transport.
 * The payload uses only verified catalog data (APPLIED source mapping, exact barcode string, pack, unit, price, VAT).
 * Every problem is reported per field so the Admin can see exactly what blocks a future live sync.
 */
import { createHash } from "node:crypto";
import { SmartLifeDryRunAdapter } from "./erp-adapter";
import { toHalalas } from "./commerce-rules";

export interface ErpSourceLine {
  lineNo: number;
  productId: number;
  variantId: number | null;
  quantity: number;
  name: string;
  barcode: string | null;
  packLabel: string | null;
  packQuantity: number | null;
  salesUnit: string | null;
  price: number | null;
  currency: string | null;
  vatRate: number | null;
  priceTaxInclusion: string | null;
  mapping: { key: string; status: string; sourceRow: number | null; sourceBarcode: string | null } | null;
}
export interface FieldError { line: number | null; field: string; message: string }

export function buildErpPreview(identity: { externalId: string; revision: number }, lines: ErpSourceLine[]) {
  const errors: FieldError[] = [];
  if (!lines.length) errors.push({ line: null, field: "lines", message: "At least one line is required" });
  const payloadLines = lines.map(l => {
    const e = (field: string, message: string) => errors.push({ line: l.lineNo, field, message });
    if (!Number.isSafeInteger(l.quantity) || l.quantity < 1) e("quantity", "Quantity must be a positive integer");
    if (!l.barcode) e("barcode", "No ERP barcode on this product/pack");
    else if (!/^[0-9]+$/.test(l.barcode)) e("barcode", "Barcode must be digits only (stored as text)");
    if (l.price == null || l.price < 0.01) e("price", "Price is missing");
    if (l.currency !== "SAR") e("currency", "Currency must be SAR");
    if (l.vatRate == null) e("vatRate", "VAT rate is missing");
    else if (l.vatRate > 0 && (l.priceTaxInclusion ?? "unspecified") === "unspecified") e("priceTaxInclusion", "Tax inclusion not configured for a taxable item");
    if (!l.salesUnit) e("salesUnit", "Sales unit is missing");
    if (!l.mapping) e("mapping", "No ERP source mapping for this product/pack");
    else {
      if (l.mapping.status !== "APPLIED") e("mapping", `Mapping status is ${l.mapping.status}`);
      if (l.barcode && l.mapping.sourceBarcode !== l.barcode) e("barcode", "Barcode does not match the mapped source row");
    }
    return {
      lineNo: l.lineNo,
      itemBarcode: l.barcode,
      quantity: l.quantity,
      unit: l.salesUnit,
      pack: l.packLabel == null ? null : { label: l.packLabel, quantity: l.packQuantity },
      unitPrice: l.price,
      unitPriceMinor: l.price == null ? null : toHalalas(l.price),
      currency: l.currency,
      vatRate: l.vatRate,
      priceTaxInclusion: l.priceTaxInclusion,
      futuremed: { productId: l.productId, variantId: l.variantId, name: l.name },
      mappingReference: l.mapping ? { key: l.mapping.key, sourceRow: l.mapping.sourceRow } : null,
    };
  });
  let adapterResult: ReturnType<SmartLifeDryRunAdapter["previewOrder"]> | null = null;
  if (!errors.length) {
    try {
      adapterResult = new SmartLifeDryRunAdapter().previewOrder({ ...identity,
        lines: payloadLines.map(p => ({ externalProductId: p.itemBarcode!, quantity: p.quantity, unitPriceMinor: p.unitPriceMinor! })) });
    } catch (err) {
      errors.push({ line: null, field: "order", message: (err as Error).message });
    }
  }
  // Deterministic key even when invalid, so the Admin can see what a retry would reuse.
  const idempotencyKey = adapterResult?.idempotencyKey
    ?? createHash("sha256").update(JSON.stringify(["smartlife", identity.externalId, identity.revision])).digest("hex");
  return {
    mode: "dry-run" as const,
    sent: false as const,
    valid: errors.length === 0,
    idempotencyKey,
    payload: { externalId: identity.externalId, revision: identity.revision, currency: "SAR", lines: payloadLines },
    totals: adapterResult ? { lineCount: adapterResult.lineCount, totalMinor: adapterResult.totalMinor } : null,
    errors,
  };
}

/** Stable external id for an ad-hoc (no order) preview: identical lines give the identical key. */
export const adHocExternalId = (lines: { productId: number; variantId: number | null; quantity: number }[]) =>
  "preview-" + createHash("sha256").update(JSON.stringify(lines.map(l => [l.productId, l.variantId, l.quantity]))).digest("hex").slice(0, 16);
