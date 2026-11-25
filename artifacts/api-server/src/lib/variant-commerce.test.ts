import assert from "node:assert/strict";
import test from "node:test";
import { computeOrderTax, effectiveTaxInclusion, LineError, priceLine, variantPublicationMissing, type ProductCommerce, type VariantCommerce } from "./variant-commerce";
import { publicationMissing } from "./product-publication";
import { buildErpPreview, type ErpSourceLine } from "./erp-preview";

const parent: ProductCommerce = {
  id: 39, name: "Distance Gauge 15 mm", sku: "DG-15", status: "published", price: null, barcode: null, currency: null, vatRate: null,
  salesUnit: null, packLabel: null, packQuantity: null, priceTaxInclusion: "unspecified", inStock: true, stockQty: 20,
};
const v = (o: Partial<VariantCommerce>): VariantCommerce => ({
  id: 1, productId: 39, packLabel: "Set of 5", packQuantity: 5, barcode: "69369067", price: "400.00", currency: "SAR", vatRate: "0.00",
  salesUnit: "حبة", priceTaxInclusion: "unspecified", active: true, availableForSale: true, ...o,
});
const packs = [v({}), v({ id: 2, packLabel: "Set of 10", packQuantity: 10, barcode: "96326658" })];

const code = (fn: () => unknown) => { try { fn(); } catch (e) { return (e as LineError).code; } return "ok"; };

test("pack products require an explicit, owned, saleable pack; price comes from the pack", () => {
  assert.equal(code(() => priceLine(parent, packs, null, 1)), "variant_required");
  assert.equal(code(() => priceLine(parent, packs, 999, 1)), "variant_mismatch");
  assert.equal(code(() => priceLine(parent, [v({ productId: 40 })], 1, 1)), "variant_mismatch");
  assert.equal(code(() => priceLine(parent, [v({ availableForSale: null })], 1, 1)), "variant_unavailable");
  assert.equal(code(() => priceLine(parent, [v({ active: false })], 1, 1)), "variant_unavailable");
  assert.equal(code(() => priceLine({ ...parent, status: "draft" }, packs, 1, 1)), "unavailable");
  const line = priceLine(parent, packs, 2, 3);
  assert.deepEqual([line.variantId, line.price, line.subtotal, line.barcode, line.packQuantity, line.vatRate, line.salesUnit], [2, 400, 1200, "96326658", 10, 0, "حبة"]);
});

test("15% VAT with unspecified treatment is a setup error; 0% stays exact", () => {
  assert.equal(code(() => priceLine(parent, [v({ vatRate: "15.00" })], 1, 1)), "tax_setup_required");
  assert.equal(priceLine(parent, [v({ vatRate: "15.00" })], 1, 1, { deferTaxSetup: true }).priceTaxInclusion, "unspecified");
  assert.equal(priceLine({ ...parent, priceTaxInclusion: "exclusive" }, [v({ vatRate: "15.00" })], 1, 1).priceTaxInclusion, "exclusive");
  assert.equal(effectiveTaxInclusion({ priceTaxInclusion: "exclusive" }, { priceTaxInclusion: "inclusive" }), "inclusive");
  const zero = computeOrderTax([{ subtotal: 400, vatRate: 0, priceTaxInclusion: "unspecified" }], 0);
  assert.deepEqual([zero.vatTotal, zero.total], [0, 400]);
});

test("VAT: exclusive adds, inclusive extracts, discount allocated proportionally", () => {
  const ex = computeOrderTax([{ subtotal: 900, vatRate: 15, priceTaxInclusion: "exclusive" }], 0);
  assert.deepEqual([ex.vatTotal, ex.total], [135, 1035]);
  const inc = computeOrderTax([{ subtotal: 1150, vatRate: 15, priceTaxInclusion: "inclusive" }], 0);
  assert.deepEqual([inc.vatTotal, inc.total], [150, 1150]);
  const mixed = computeOrderTax([
    { subtotal: 1000, vatRate: 15, priceTaxInclusion: "exclusive" },
    { subtotal: 1000, vatRate: 0, priceTaxInclusion: "unspecified" },
  ], 200);
  assert.deepEqual(mixed.lines.map(l => l.net), [900, 900]);
  assert.deepEqual([mixed.vatTotal, mixed.total], [135, 1935]);
  assert.throws(() => computeOrderTax([{ subtotal: 10, vatRate: 15, priceTaxInclusion: "unspecified" }], 0));
});

test("publication: saleable packs replace parent price/barcode, which must stay NULL", () => {
  assert.deepEqual(variantPublicationMissing(parent, packs), []);
  assert.ok(variantPublicationMissing({ ...parent, price: "400" }, packs).includes("parentPriceWithVariants"));
  assert.ok(variantPublicationMissing({ ...parent, barcode: "1" }, packs).includes("parentBarcodeWithVariants"));
  assert.ok(variantPublicationMissing(parent, packs.map(p => ({ ...p, availableForSale: null }))).includes("variantSaleable"));
  assert.ok(variantPublicationMissing(parent, [v({ vatRate: "15" })]).includes("taxInclusion"));
  const ready = { nameAr: "مقياس", nameEn: "Gauge", sku: "DG-15", price: null, categoryId: 1, stockQty: 5, inStock: true, imageUrl: "https://example.com/a.png", barcode: null, priceTaxInclusion: "unspecified" as const };
  assert.deepEqual(publicationMissing(ready, [], true, true, packs), []);
  assert.ok(publicationMissing({ ...ready, price: "1", vatRate: "15", currency: "SAR" }, [], true, true, []).includes("taxInclusion"));
  assert.deepEqual(publicationMissing({ ...ready, price: "1", vatRate: "0", currency: "SAR" }, [], true, true, []), []);
});

test("ERP preview: field-level errors, exact barcode strings, deterministic idempotency, never sent", () => {
  const line: ErpSourceLine = { lineNo: 1, productId: 39, variantId: 1, quantity: 2, name: "Gauge", barcode: "69369067", packLabel: "Set of 5", packQuantity: 5,
    salesUnit: "حبة", price: 400, currency: "SAR", vatRate: 0, priceTaxInclusion: "unspecified",
    mapping: { key: "k", status: "APPLIED", sourceRow: 8, sourceBarcode: "69369067" } };
  const ok = buildErpPreview({ externalId: "X", revision: 0 }, [line]);
  assert.equal(ok.valid, true); assert.equal(ok.sent, false); assert.equal(ok.totals!.totalMinor, 80000);
  assert.equal(ok.idempotencyKey, buildErpPreview({ externalId: "X", revision: 0 }, [line]).idempotencyKey);
  const bad = buildErpPreview({ externalId: "X", revision: 0 }, [{ ...line, barcode: "04843665", vatRate: 15, salesUnit: null,
    mapping: { key: "m", status: "NEEDS_OWNER_CONFIRMATION", sourceRow: 109, sourceBarcode: "04843665" } }]);
  assert.equal(bad.valid, false);
  assert.deepEqual(bad.errors.map(e => e.field).sort(), ["mapping", "priceTaxInclusion", "salesUnit"]);
  assert.equal(bad.payload.lines[0].itemBarcode, "04843665");
});

test("display price incl. VAT uses checkout rules and never guesses", async () => {
  const { unitPriceWithVat } = await import("./variant-data");
  assert.equal(unitPriceWithVat("800.00", "15.00", "exclusive"), 920);
  assert.equal(unitPriceWithVat("750.00", "0.00", "exclusive"), 750);
  assert.equal(unitPriceWithVat("920.00", "15.00", "inclusive"), 920, "inclusive price already contains VAT");
  assert.equal(unitPriceWithVat("800.00", null, "exclusive"), null, "unknown rate stays unknown");
  assert.equal(unitPriceWithVat("800.00", "15.00", "unspecified"), null, "taxable without treatment is not guessed");
  assert.equal(unitPriceWithVat(null, "15.00", "exclusive"), null);
});
