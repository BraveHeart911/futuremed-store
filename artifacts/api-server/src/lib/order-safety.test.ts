import assert from "node:assert/strict";
import test from "node:test";
import { escapeHtml, hasSubmittedPaymentClaim, validateAndPriceLines } from "./order-safety";

test("rejects fake paid and payment provider claims", () => {
  assert.equal(hasSubmittedPaymentClaim({ paymentStatus: "paid" }), true);
  assert.equal(hasSubmittedPaymentClaim({ moyasarPaymentId: "fake" }), true);
  assert.equal(hasSubmittedPaymentClaim({ moyasarPaymentId: null }), false);
});

test("prices from authoritative product rows and validates stock", () => {
  const result = validateAndPriceLines([{ productId: 1, productName: "A", productSku: "S", price: "12.50", inStock: true, stockQty: 2, quantity: 2 }]);
  assert.equal(result.total, 25);
  assert.throws(() => validateAndPriceLines([{ productId: 1, productName: "A", productSku: "S", price: "1", inStock: true, stockQty: 1, quantity: 2 }]));
});

test("escapes invoice values", () => {
  assert.equal(escapeHtml(`<script>"&'</script>`), "&lt;script&gt;&quot;&amp;&#39;&lt;/script&gt;");
});