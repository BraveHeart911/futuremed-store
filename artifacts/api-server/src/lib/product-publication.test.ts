import assert from "node:assert/strict";
import test from "node:test";
import { imageCandidate, isImageUrl, publicationMissing } from "./product-publication";

const ready = {
  nameAr: "منتج اختبار", nameEn: "Test product", sku: "TEST-ONLY",
  price: "12.50", categoryId: 1, stockQty: 1, inStock: true,
  imageUrl: "https://example.com/product.png",
};
test("drafts have unknown commerce, never implicitly valid zeroes", () => {
  assert.deepEqual(publicationMissing({ ...ready, sku: null, price: null, stockQty: null, inStock: null, imageUrl: null }, []),
    ["sku", "price", "stockQty", "inStock", "image"]);
});
test("complete records are publishable; category existence is checked", () => {
  assert.deepEqual(publicationMissing(ready, []), []);
  assert.deepEqual(publicationMissing(ready, [], false), ["categoryId"]);
});
test("stock and availability must be deliberate and consistent", () => {
  assert.ok(publicationMissing({ ...ready, stockQty: 0 }, []).includes("stockAvailability"));
  assert.deepEqual(publicationMissing({ ...ready, inStock: false, stockQty: 0 }, []), []);
  assert.ok(publicationMissing({ ...ready, stockQty: -1 }, []).includes("stockQty"));
});
test("zero prices and missing bilingual names cannot be published", () => {
  assert.ok(publicationMissing({ ...ready, price: "0" }, []).includes("price"));
  assert.ok(publicationMissing({ ...ready, nameAr: null }, []).includes("nameAr"));
  assert.deepEqual(publicationMissing({ ...ready, nameAr: null, nameEn: null }, [], true, false), []);
});
test("legacy media remains compatible and unpublished media cannot be used for publication", () => {
  assert.equal(imageCandidate(ready, []), ready.imageUrl);
  assert.equal(imageCandidate(ready, [{ type: "image", publication: "draft", url: ready.imageUrl }]), null);
  assert.equal(imageCandidate(ready, [{ type: "model", publication: "published", url: "https://example.com/future.glb" }]), null);
});
test("image addresses must be HTTPS without credentials or alternate ports", () => {
  for (const bad of ["", "file:///image.png", "http://example.com/image.png", "https://u:p@example.com/a", "https://example.com:123/a"]) {
    assert.equal(isImageUrl(bad), false);
  }
  assert.equal(isImageUrl(ready.imageUrl), true);
});
