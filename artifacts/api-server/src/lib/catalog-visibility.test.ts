import test from "node:test";
import assert from "node:assert/strict";
import { priceLine, validBarcode, type ProductCommerce } from "./variant-commerce";
import { publicationMissing, purchaseMissing } from "./product-publication";

const product = {
  id: 1, name: "Isolated barcode product", sku: null, status: "published",
  price: "10", barcode: "04843665", currency: "SAR", vatRate: "0",
  salesUnit: "حبة", packLabel: "Box of 12", packQuantity: 12,
  priceTaxInclusion: "exclusive" as const, inStock: true, stockQty: 4,
} satisfies ProductCommerce;
test("a valid Smart Life barcode permits purchase without inventing an SKU", () => {
  const line = priceLine(product, [], null, 2);
  assert.equal(line.productSku, "");
  assert.equal(line.barcode, "04843665");
  assert.equal(line.quantity, 2);
  assert.equal(line.packQuantity, 12);
  assert.equal(line.subtotal, 20, "pack metadata never multiplies or divides stored price");
});
test("unknown availability or stock never authorizes purchase, even with a known barcode/price", () => {
  for (const changes of [{ stockQty: null }, { inStock: null }, { inStock: false }, { stockQty: 0 }, { stockQty: -1 }]) {
    assert.throws(() => priceLine({ ...product, ...changes }, [], null, 1), /unavailable/);
    assert.ok(purchaseMissing({ ...product, ...changes }, []).length);
  }
});
test("catalog visibility accepts unknown commercial fields; draft purchase remains blocked", () => {
  const draft = { ...product, status: "draft", nameAr: "منتج اختبار", nameEn: "Test product", categoryId: 1,
    imageUrl: "https://example.com/original.jpg", stockQty: null, inStock: null, price: null, vatRate: null };
  assert.deepEqual(publicationMissing(draft, [], true, true, []), []);
  assert.ok(purchaseMissing(draft, []).includes("stockQty"));
  assert.throws(() => priceLine(draft, [], null, 1), /unavailable/);
});
test("internal barcode validation preserves leading zeros, rejects blank or whitespace-bearing identifiers", () => {
  assert.equal(validBarcode("04843665"), true);
  assert.equal(validBarcode("SL-001/BOX.12"), true);
  for (const value of [null, "", " 123", "12 34", "x".repeat(65)]) assert.equal(validBarcode(value), false);
});
