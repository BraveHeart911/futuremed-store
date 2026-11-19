// Development preview only. Creates and removes only its own disposable records.
import assert from "node:assert/strict";
const base = "http://localhost:80/api";
async function req(path, method = "GET", data) {
  const r = await fetch(base + path, {
    method, headers: { "content-type": "application/json" },
    body: data ? JSON.stringify(data) : undefined,
  });
  const text = await r.text();
  return { status: r.status, data: text ? JSON.parse(text) : null };
}
const before = (await req("/products")).data;
const categoriesBefore = (await req("/categories")).data;
assert.equal(before.length, 12);
const drafts = (await req("/admin/products")).data.filter(p => p.status === "draft");
assert.equal(drafts.length, 7);
for (const p of drafts) {
  for (const field of ["sku", "price", "stockQty", "inStock", "imageUrl"]) assert.equal(p[field], null);
  assert.equal(p.media.length, 0);
  assert.equal((await req(`/products/${p.id}`)).status, 404);
  assert.equal((await req(`/products?search=${encodeURIComponent(p.name)}`)).data.length, 0);
  assert.ok(!(await req(`/products?categoryId=${p.categoryId}`)).data.some(row => row.id === p.id));
  assert.ok(!(await req("/products?featured=true")).data.some(row => row.id === p.id));
  assert.ok(!(await req("/offers")).data.some(row => row.productId === p.id));
  assert.equal((await req("/cart/items", "POST", { sessionId: "draft-block-check", productId: p.id, quantity: 1 })).status, 404);
  assert.equal((await req(`/admin/products/${p.id}/publish`, "POST")).status, 422);
}
console.log("PASS: seven drafts hidden from detail, search, category, featured, offers and cart; incomplete publishing rejected.");
let id, offerId;
try {
  const created = await req("/admin/products", "POST", { nameEn: "TEMP lifecycle check", nameAr: "اختبار مؤقت لدورة المنتج", categoryId: 1 });
  assert.equal(created.status, 201); id = created.data.id;
  assert.equal(created.data.status, "draft");
  assert.equal((await req(`/admin/products/${id}`, "PATCH", { sku: before[0].sku })).status, 409);
  assert.equal((await req(`/admin/products/${id}`, "PATCH", { status: "published" })).status, 400);
  assert.equal((await req(`/admin/products/${id}/publish`, "POST")).status, 422);
  await req(`/admin/products/${id}`, "PATCH", {
    sku: `TEMP-CHECK-${id}`, price: 1, stockQty: 1, inStock: true,
    imageUrl: "https://127.0.0.1/not-a-product.png",
  });
  assert.equal((await req(`/admin/products/${id}/publish`, "POST")).status, 422);
  // Known public sample used exclusively on this temporary fixture, never on real products.
  await req(`/admin/products/${id}`, "PATCH", { imageUrl: "https://www.gstatic.com/webp/gallery/1.webp" });
  const published = await req(`/admin/products/${id}/publish`, "POST");
  assert.equal(published.status, 200, JSON.stringify(published.data));
  assert.equal((await req(`/products/${id}`)).status, 200);
  assert.equal((await req(`/admin/products/${id}`, "PATCH", { price: null })).status, 422);
  assert.equal((await req(`/products/${id}`)).data.price, 1);
  const offer = await req("/admin/offers", "POST", { titleAr: "عرض اختبار مؤقت", titleEn: "TEMP lifecycle offer", descriptionAr: "", descriptionEn: "", productId: id, enabled: true });
  assert.equal(offer.status, 201); offerId = offer.data.id;
  assert.ok((await req("/offers")).data.some(o => o.id === offerId));
  const sessionId = `lifecycle-test-${id}`;
  const cart = await req("/cart/items", "POST", { sessionId, productId: id, quantity: 1 });
  assert.equal(cart.status, 201);
  const cartId = cart.data.items[0].id;
  assert.equal((await req(`/admin/products/${id}/unpublish`, "POST")).status, 200);
  assert.equal((await req(`/products/${id}`)).status, 404);
  assert.ok(!(await req("/offers")).data.some(o => o.id === offerId));
  assert.equal((await req(`/cart?sessionId=${sessionId}`)).data.items.length, 0);
  assert.equal((await req(`/cart/items/${cartId}`, "PATCH", { sessionId, quantity: 1 })).status, 400);
  assert.equal((await req("/orders", "POST", {
    sessionId, customerName: "Temporary test", customerEmail: "test@example.com",
    customerPhone: "0000000000", shippingAddress: "Temporary test only",
  })).status, 400);
  console.log("PASS: valid publish, unique SKU, private image denial, published edit rollback, unpublish, offer/stale cart/checkout guards.");
} finally {
  if (offerId) assert.equal((await req(`/admin/offers/${offerId}`, "DELETE")).status, 204);
  if (id) assert.equal((await req(`/admin/products/${id}`, "DELETE")).status, 204);
}
assert.deepEqual((await req("/products")).data, before);
assert.deepEqual((await req("/categories")).data, categoriesBefore);
assert.equal((await req("/admin/products")).data.length, 19);
console.log("PASS: public 12 unchanged; 7 original drafts retained; temporary data cleaned.");
