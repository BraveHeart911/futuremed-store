/**
 * End-to-end API checks against an ISOLATED throwaway PostgreSQL cluster (never the project database).
 * Run via scripts/run-isolated-integration.sh, which creates the cluster, copies the dev SCHEMA only,
 * starts the built API with test-only admin credentials, runs this file, and destroys everything.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import pg from "pg";

const BASE = process.env.IT_BASE!;
const DB = new pg.Pool({ connectionString: process.env.IT_DATABASE_URL! });
const ORIGIN = BASE;
const A1 = { email: process.env.ADMIN_PRIMARY_EMAIL!, password: process.env.ADMIN_PRIMARY_PASSWORD! };
const A2 = { email: process.env.ADMIN_SECONDARY_EMAIL!, password: process.env.ADMIN_SECONDARY_PASSWORD! };

async function call(path: string, init: { method?: string; body?: unknown; cookie?: string; csrf?: string; origin?: string | null; ip?: string } = {}) {
  const headers: Record<string, string> = { Accept: "application/json", "X-Forwarded-For": init.ip ?? "10.0.0.1" };
  if (init.body !== undefined) headers["Content-Type"] = "application/json";
  if (init.cookie) headers.Cookie = init.cookie;
  if (init.csrf) headers["x-csrf-token"] = init.csrf;
  if (init.origin !== null) headers.Origin = init.origin ?? ORIGIN;
  const res = await fetch(BASE + path, { method: init.method ?? "GET", headers, body: init.body === undefined ? undefined : JSON.stringify(init.body) });
  const text = await res.text();
  let json: any = null; try { json = JSON.parse(text); } catch { /* not json */ }
  return { status: res.status, json, text, setCookie: res.headers.get("set-cookie") };
}
async function login(a: { email: string; password: string }, ip = "10.0.0.2") {
  const r = await call("/api/admin-auth/login", { method: "POST", body: a, ip });
  assert.equal(r.status, 200, r.text);
  const cookie = r.setCookie!.split(";")[0];
  return { cookie, csrf: r.json.csrfToken as string };
}

let productId = 0, categoryId = 0;
test("maintenance: persists text/photo requests privately without email or order creation", async () => {
  const input = { manufacturer: "candela", model: "GentleMAX Pro Pluse", name: "Isolated maintenance customer", phone: "+966500000001", message: "Error E12" };
  const bytes = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aN8sAAAAASUVORK5CYII=", "base64");
  const before = (await DB.query("SELECT count(*) FROM orders")).rows[0].count;
  assert.equal((await call("/api/maintenance-config")).json.submissionEnabled, true);
  const text = await call("/api/maintenance-requests", { method: "POST", body: input, ip: "10.30.0.1" });
  assert.equal(text.status, 201, text.text);
  const image = await call("/api/maintenance-requests", { method: "POST", body: { ...input, manufacturer: "lutronic", model: "Spectra XT", message: "", photos: [{ data: bytes.toString("base64") }] }, ip: "10.30.0.2" });
  assert.equal(image.status, 201, image.text);
  const row = (await DB.query("SELECT * FROM maintenance_requests WHERE id=$1", [image.json.id])).rows[0];
  assert.equal(row.email, null); assert.equal(row.message, null); assert.equal(row.model, "Spectra XT"); assert.equal(row.manufacturer, "lutronic");
  const saved = (await DB.query("SELECT * FROM maintenance_request_photos WHERE request_id=$1", [image.json.id])).rows[0];
  assert.deepEqual(saved.data, bytes);
  assert.equal((await call(`/api/admin/maintenance/${image.json.id}/photos/${saved.id}`)).status, 401);
  const admin = await login(A1, "10.30.0.3");
  const list = await call("/api/admin/maintenance", { cookie: admin.cookie });
  const record = list.json.find((r: any) => r.id === image.json.id);
  assert.equal("email" in record, false); assert.equal("data" in record.photos[0], false);
  const privatePhoto = await fetch(BASE + record.photos[0].url, { headers: { Cookie: admin.cookie } });
  assert.equal(privatePhoto.status, 200); assert.match(privatePhoto.headers.get("cache-control")!, /no-store/);
  assert.deepEqual(Buffer.from(await privatePhoto.arrayBuffer()), bytes);
  assert.equal((await call(`/api/admin/maintenance/${text.json.id}/photos/${saved.id}`, { cookie: admin.cookie })).status, 404);
  assert.equal((await call(`/api/admin/maintenance/${image.json.id}`, { method: "PATCH", cookie: admin.cookie, body: { status: "closed" } })).status, 403);
  assert.equal((await call(`/api/admin/maintenance/${image.json.id}`, { method: "PATCH", ...admin, body: { status: "in_progress" } })).status, 200);
  for (const [n, body] of [{ ...input, manufacturer: "lutronic", model: "Clarity II" }, { ...input, model: "Spectra" }, { ...input, message: " " }, { ...input, photos: [{ data: Buffer.from("<svg/>").toString("base64") }] }].entries())
    assert.equal((await call("/api/maintenance-requests", { method: "POST", body, ip: `10.31.0.${n + 1}` })).status, 400);
  assert.equal((await DB.query("SELECT count(*) FROM orders")).rows[0].count, before);
});
test("setup: published test product in isolated DB", async () => {
  const c = await DB.query("INSERT INTO categories(name,slug) VALUES('IT Category','it-cat') RETURNING id");
  categoryId = c.rows[0].id;
  const p = await DB.query(`INSERT INTO products(name,name_en,name_ar,sku,price,currency,category_id,in_stock,stock_qty,status)
    VALUES('IT Product','IT Product','منتج اختبار','IT-1',1000,'SAR',$1,true,50,'published') RETURNING id`, [categoryId]);
  productId = p.rows[0].id;
  await DB.query("UPDATE products SET vat_rate = 0 WHERE id = $1", [productId]);
  await DB.query(`INSERT INTO products(name,name_en,status,category_id) VALUES('IT Draft','IT Draft','draft',$1)`, [categoryId]);
});

test("admin: anonymous access is rejected on every admin namespace", async () => {
  for (const p of ["/api/admin/products", "/api/admin/coupons", "/api/admin/customers", "/api/admin/analytics", "/api/admin/audit", "/api/admin/erp/jobs", "/api/dashboard/stats", "/api/admin/anything-new"])
    assert.equal((await call(p)).status, 401, p);
  assert.equal((await call("/api/admin/coupons", { method: "POST", body: {} })).status, 401);
});

test("admin: exactly two super admins are bootstrapped; a third cannot exist", async () => {
  assert.equal((await call("/api/admin-auth/session")).json.setupRequired, false);
  const { rows } = await DB.query("SELECT slot FROM super_admins ORDER BY slot");
  assert.deepEqual(rows.map(r => r.slot), [1, 2]);
  await assert.rejects(DB.query("INSERT INTO super_admins(slot,email,password_hash) VALUES(3,'x@y.z','h')"));
  const hash = (await DB.query("SELECT password_hash FROM super_admins WHERE slot=1")).rows[0].password_hash;
  assert.match(hash, /^\$argon2id\$/);
});

test("admin: login, generic errors, CSRF, session rotation, logout revocation", async () => {
  const bad = await call("/api/admin-auth/login", { method: "POST", body: { email: A1.email, password: "wrong-password-123" }, ip: "10.0.0.3" });
  const unknown = await call("/api/admin-auth/login", { method: "POST", body: { email: "nobody@example.com", password: "wrong-password-123" }, ip: "10.0.0.3" });
  assert.equal(bad.status, 401); assert.equal(unknown.status, 401); assert.equal(bad.text, unknown.text);
  assert.equal((await call("/api/admin-auth/login", { method: "POST", body: A1, origin: "https://evil.example" })).status, 403);

  const s1 = await login(A1);
  assert.match(s1.cookie, /^__Host-fmc_admin=/);
  assert.equal((await call("/api/admin/coupons", { cookie: s1.cookie })).status, 200);
  assert.equal((await call("/api/admin/referral-settings", { method: "PUT", cookie: s1.cookie, body: { rewardSar: 500, thresholdSar: 10000, enabled: false } })).status, 403, "missing CSRF");
  assert.equal((await call("/api/admin/referral-settings", { method: "PUT", cookie: s1.cookie, csrf: s1.csrf, origin: "https://evil.example", body: { rewardSar: 500, thresholdSar: 10000, enabled: false } })).status, 403, "cross origin");
  assert.equal((await call("/api/admin/referral-settings", { method: "PUT", cookie: s1.cookie, csrf: s1.csrf, body: { rewardSar: 750, thresholdSar: 12000, enabled: false } })).status, 200);
  assert.equal((await DB.query("SELECT reward_sar::float r FROM referral_settings")).rows[0].r, 750);

  // Re-login with an existing cookie rotates the session and kills the old token.
  const r2 = await call("/api/admin-auth/login", { method: "POST", body: A1, cookie: s1.cookie });
  const rotated = r2.setCookie!.split(";")[0];
  assert.notEqual(rotated, s1.cookie);
  assert.equal((await call("/api/admin/coupons", { cookie: s1.cookie })).status, 401, "old session revoked");
  assert.equal((await call("/api/admin/coupons", { cookie: rotated })).status, 200);

  const s2 = await login(A2);
  assert.equal((await call("/api/admin-auth/logout", { method: "POST", cookie: s2.cookie, csrf: s2.csrf })).status, 204);
  assert.equal((await call("/api/admin/coupons", { cookie: s2.cookie })).status, 401, "logout invalidates");
});

test("admin: expired sessions are rejected (idle and absolute)", async () => {
  const s = await login(A1);
  await DB.query("UPDATE admin_sessions SET last_seen_at = now() - interval '31 minutes'");
  assert.equal((await call("/api/admin/coupons", { cookie: s.cookie })).status, 401);
  const t = await login(A1);
  await DB.query("UPDATE admin_sessions SET expires_at = now() - interval '1 second'");
  assert.equal((await call("/api/admin/coupons", { cookie: t.cookie })).status, 401);
});

test("admin: audit log records events, holds no secrets, and is append-only", async () => {
  const { rows } = await DB.query("SELECT * FROM security_audit");
  assert.ok(rows.some(r => r.action === "login" && r.outcome === "failed"));
  assert.ok(rows.some(r => r.action === "csrf-rejected"));
  assert.ok(rows.some(r => r.action === "referral-settings"));
  const blob = JSON.stringify(rows);
  for (const secret of [A1.password, A2.password, "wrong-password-123"]) assert.ok(!blob.includes(secret));
  await assert.rejects(DB.query("UPDATE security_audit SET outcome='x'"));
  await assert.rejects(DB.query("DELETE FROM security_audit"));
});

test("drafts never reach public list, search, detail, filters or cart", async () => {
  const list = await call("/api/products?search=IT");
  assert.deepEqual(list.json.map((p: any) => p.name), ["IT Product"]);
  const draft = (await DB.query("SELECT id FROM products WHERE status='draft'")).rows[0].id;
  assert.equal((await call(`/api/products/${draft}`)).status, 404);
  const add = await call("/api/cart/items", { method: "POST", body: { sessionId: "sess-draft-000000", productId: draft, quantity: 1 } });
  assert.ok(add.status >= 400, `draft add status ${add.status}`);
});

test("filters: only verified compatibility is public", async () => {
  const mf = (await DB.query("INSERT INTO device_manufacturers(name_en,name_ar) VALUES('ItMaker','ItMaker') RETURNING id")).rows[0].id;
  const md = (await DB.query("INSERT INTO device_models(manufacturer_id,name_en,name_ar) VALUES($1,'ItModel','ItModel') RETURNING id", [mf])).rows[0].id;
  await DB.query("INSERT INTO product_compatibility(product_id,model_id,state,evidence) VALUES($1,$2,'needs-review','name only')", [productId, md]);
  assert.equal((await call("/api/catalog-filters")).json.deviceModels.length, 0);
  assert.equal((await call(`/api/products?deviceModelId=${md}`)).json.length, 0);
  await DB.query("UPDATE product_compatibility SET state='verified' WHERE model_id=$1", [md]);
  assert.equal((await call("/api/catalog-filters")).json.deviceModels.length, 1);
  assert.equal((await call(`/api/products?deviceManufacturerId=${mf}`)).json.length, 1);
  const card = (await call(`/api/products?deviceManufacturerId=${mf}`)).json.find((p: any) => p.id === productId);
  assert.deepEqual(card.compatibleDevices, [{ manufacturerEn: "ItMaker", manufacturerAr: "ItMaker", modelEn: "ItModel", modelAr: "ItModel" }],
    "refined cards expose verified compatibility only");
});

test("coupons: created inactive, validated server-side, snapshotted, limits enforced", async () => {
  const s = await login(A1, "10.0.0.9");
  const created = await call("/api/admin/coupons", { method: "POST", cookie: s.cookie, csrf: s.csrf,
    body: { code: "WELCOME10", campaignName: "IT", kind: "percent", value: 10, usageLimit: 1 } });
  assert.equal(created.status, 201); assert.equal(created.json.active, false);
  const order = async (sid: string, codes?: string[]) => {
    await call("/api/cart/items", { method: "POST", body: { sessionId: sid, productId, quantity: 2 } });
    return call("/api/orders", { method: "POST", body: { sessionId: sid, customerName: "Test", customerEmail: "t@example.com",
      customerPhone: "0500000000", shippingAddress: "Riyadh", ...(codes ? { couponCodes: codes } : {}) } });
  };
  assert.equal((await order("sess-coupon-aaaaaa", ["WELCOME10"])).status, 400, "inactive coupon rejected");
  await call(`/api/admin/coupons/${created.json.id}/active`, { method: "PATCH", cookie: s.cookie, csrf: s.csrf, body: { active: true } });
  const ok = await order("sess-coupon-bbbbbb", ["WELCOME10"]);
  assert.equal(ok.status, 201, ok.text);
  const row = (await DB.query("SELECT subtotal::float, discount_total::float d, total::float, discount_snapshot FROM orders WHERE id=$1", [ok.json.id])).rows[0];
  assert.equal(row.subtotal, 2000); assert.equal(row.d, 200); assert.equal(row.total, 1800);
  assert.equal(row.discount_snapshot[0].code, "WELCOME10");
  // Editing the coupon later never rewrites the order snapshot.
  await DB.query("UPDATE coupons SET value = 50 WHERE id=$1", [created.json.id]);
  assert.equal((await DB.query("SELECT total::float FROM orders WHERE id=$1", [ok.json.id])).rows[0].total, 1800);
  assert.equal((await order("sess-coupon-cccccc", ["WELCOME10"])).status, 400, "usage limit");
  assert.equal((await order("sess-coupon-dddddd", ["NOPE-CODE"])).status, 400, "unknown code");
  await DB.query("UPDATE coupons SET usage_limit = NULL, ends_at = now() - interval '1 minute'");
  assert.equal((await order("sess-coupon-eeeeee", ["WELCOME10"])).status, 400, "expired");
});

test("guest order ownership: another browser session cannot read an order or invoice", async () => {
  const { rows } = await DB.query("SELECT id, session_id FROM orders WHERE session_id IS NOT NULL LIMIT 1");
  const o = rows[0];
  assert.equal((await call(`/api/orders/${o.id}?sessionId=${o.session_id}`)).status, 200);
  assert.equal((await call(`/api/orders/${o.id}?sessionId=sess-attacker-zzzzzz`)).status, 403);
  const inv = await call(`/api/orders/${o.id}/invoice?sessionId=${o.session_id}&lang=en`);
  assert.equal(inv.status, 200); assert.ok(inv.text.includes('aria-label="Saudi Riyal"')); assert.ok(inv.text.includes("NOT A TAX INVOICE"));
});

test("wallet ledger is append-only and idempotent", async () => {
  const c = (await DB.query("INSERT INTO companies(name) VALUES('IT Co') RETURNING id")).rows[0].id;
  const s = await login(A2, "10.0.0.11");
  const body = { companyId: c, amount: 25, note: "IT adjustment" };
  const key = "it-adjust-0001-abcdef";
  const first = await call("/api/admin/wallet-adjustments", { method: "POST", cookie: s.cookie, csrf: s.csrf, body });
  assert.equal(first.status, 400, "idempotency key required");
  const h = { "idempotency-key": key };
  const send = () => fetch(BASE + "/api/admin/wallet-adjustments", { method: "POST", headers: { "Content-Type": "application/json", Cookie: s.cookie, "x-csrf-token": s.csrf, Origin: ORIGIN, ...h }, body: JSON.stringify(body) });
  assert.equal((await send()).status, 201); assert.equal((await send()).status, 200);
  assert.equal((await DB.query("SELECT count(*)::int n FROM wallet_ledger")).rows[0].n, 1);
  await assert.rejects(DB.query("UPDATE wallet_ledger SET amount = 999"));
  await assert.rejects(DB.query("DELETE FROM wallet_ledger"));
  await assert.rejects(DB.query("INSERT INTO referrals(referrer_company_id,referred_company_id,code) VALUES($1,$1,'X')", [c]), "self referral blocked by DB");
});

test("analytics: no consent → nothing stored; stored rows have no PII; anonymous flagged", async () => {
  const before = (await DB.query("SELECT count(*)::int n FROM analytics_events")).rows[0].n;
  assert.equal((await call("/api/analytics/events", { method: "POST", body: { name: "page_view", visitorId: "v1", sessionId: "s1" } })).status, 204);
  assert.equal((await DB.query("SELECT count(*)::int n FROM analytics_events")).rows[0].n, before);
  const r = await call("/api/analytics/events", { method: "POST", ip: "203.0.113.77", body: { consent: true, name: "search", visitorId: "v1", sessionId: "s1",
    searchText: "Ahmed 0551112222 ahmed@clinic.sa", email: "ahmed@clinic.sa", path: "/shop?q=ahmed@clinic.sa" } });
  assert.equal(r.status, 202);
  const rows = (await DB.query("SELECT * FROM analytics_events")).rows;
  const blob = JSON.stringify(rows);
  for (const pii of ["ahmed@clinic.sa", "0551112222", "Ahmed", "203.0.113.77"]) assert.ok(!blob.includes(pii), pii);
  assert.ok(rows.every(x => x.authenticated === false));
  const cols = (await DB.query("SELECT column_name FROM information_schema.columns WHERE table_name='analytics_events'")).rows.map(r => r.column_name);
  for (const forbidden of ["ip", "ip_address", "user_agent", "email", "phone"]) assert.ok(!cols.includes(forbidden));
});

test("admin login is rate limited", async () => {
  let last = 0;
  for (let i = 0; i < 12; i++) last = (await call("/api/admin-auth/login", { method: "POST", body: { email: A1.email, password: "wrong-password-xyz" }, ip: "10.9.9.9" })).status;
  assert.equal(last, 429);
});

// ---------------------------------------------------------------- pack variants, tax, ERP, coupons, wallet
const IMG = "/product-images/batch-1/05-distance-gauges-20-22-24mm-gentle-pro.png";
let gaugeId = 0, setOf5 = 0, setOf10 = 0, taxedId = 0;
const checkout = (sid: string, extra: Record<string, unknown> = {}) => call("/api/orders", { method: "POST", body: { sessionId: sid, customerName: "Test",
  customerEmail: "t@example.com", customerPhone: "0500000000", shippingAddress: "Riyadh", ...extra } });

test("variants: display publication is explicit and separate from pack saleability; parent price/barcode stay NULL", async () => {
  const s = await login(A1, "10.0.1.1");
  gaugeId = (await DB.query(`INSERT INTO products(name,name_en,name_ar,sku,category_id,in_stock,stock_qty,status,image_url)
    VALUES('IT Gauge','IT Gauge','مقياس','IT-DG',$1,true,40,'draft',$2) RETURNING id`, [categoryId, IMG])).rows[0].id;
  setOf5 = (await DB.query(`INSERT INTO product_variants(product_id,pack_label,pack_quantity,barcode,price,currency,vat_rate,sales_unit,sort_order)
    VALUES($1,'Set of 5',5,'00012345',400,'SAR',0,'حبة',1) RETURNING id`, [gaugeId])).rows[0].id;
  setOf10 = (await DB.query(`INSERT INTO product_variants(product_id,pack_label,pack_quantity,barcode,price,currency,vat_rate,sales_unit,sort_order)
    VALUES($1,'Set of 10',10,'00067890',500,'SAR',0,'حبة',2) RETURNING id`, [gaugeId])).rows[0].id;
  // Admin preview (draft) exposes packs with exact barcodes; public never sees the draft.
  const admin = (await call("/api/admin/products", { cookie: s.cookie })).json.find((p: any) => p.id === gaugeId);
  assert.deepEqual(admin.variants.map((v: any) => v.barcode), ["00012345", "00067890"]);
  assert.ok(admin.purchaseMissingFields.includes("variantSaleable"));
  assert.equal(admin.readyToPublish, true);
  assert.equal((await call(`/api/products/${gaugeId}`)).status, 404);
  const display = await call(`/api/admin/products/${gaugeId}/publish`, { method: "POST", cookie: s.cookie, csrf: s.csrf });
  assert.equal(display.status, 200);
  assert.equal((await call(`/api/products/${gaugeId}`)).json.purchasable, false);
  const blocked = await call("/api/cart/items", { method: "POST", body: { sessionId: "sess-pack-unconfirmed", productId: gaugeId, variantId: setOf5, quantity: 1 } });
  assert.ok(blocked.status >= 400, "unconfirmed pack remains unpurchasable");
  const parentPrice = await call(`/api/admin/products/${gaugeId}`, { method: "PATCH", cookie: s.cookie, csrf: s.csrf, body: { price: 400 } });
  assert.equal(parentPrice.status, 422, "parent price rejected for pack product");
  await DB.query("UPDATE product_variants SET available_for_sale = true WHERE product_id = $1", [gaugeId]);
  const pub = await call(`/api/admin/products/${gaugeId}/publish`, { method: "POST", cookie: s.cookie, csrf: s.csrf });
  assert.equal(pub.status, 200, pub.text);
  const row = (await DB.query("SELECT price, barcode FROM products WHERE id = $1", [gaugeId])).rows[0];
  assert.deepEqual([row.price, row.barcode], [null, null]);
});

test("variants: public detail lists packs without barcodes; cart requires a pack and prices it server-side", async () => {
  const d = await call(`/api/products/${gaugeId}`);
  assert.equal(d.status, 200); assert.equal(d.json.price, 400);
  assert.deepEqual(d.json.variants.map((v: any) => [v.packLabel, v.price]), [["Set of 5", 400], ["Set of 10", 500]]);
  assert.ok(!d.text.includes("00012345") && !d.text.includes("00067890"), "no barcode in public product");
  const sid = "sess-variant-aaaaaa";
  assert.equal((await call("/api/cart/items", { method: "POST", body: { sessionId: sid, productId: gaugeId, quantity: 1 } })).json.code, "variant_required");
  const other = (await DB.query("SELECT id FROM product_variants WHERE product_id <> $1 LIMIT 1", [gaugeId])).rows[0];
  const foreignVariant = other?.id ?? 999999;
  assert.equal((await call("/api/cart/items", { method: "POST", body: { sessionId: sid, productId: gaugeId, variantId: foreignVariant, quantity: 1 } })).status, 400);
  await call("/api/cart/items", { method: "POST", body: { sessionId: sid, productId: gaugeId, variantId: setOf5, quantity: 1, price: 1 } });
  await call("/api/cart/items", { method: "POST", body: { sessionId: sid, productId: gaugeId, variantId: setOf5, quantity: 1 } });
  const cart = (await call("/api/cart/items", { method: "POST", body: { sessionId: sid, productId: gaugeId, variantId: setOf10, quantity: 1 } })).json;
  assert.equal(cart.items.length, 2, "one line per (product, pack)");
  assert.deepEqual(cart.items.map((i: any) => [i.variantId, i.quantity, i.price]), [[setOf5, 2, 400], [setOf10, 1, 500]]);
  assert.equal(cart.total, 1300, "client price ignored");
  const o = await checkout(sid);
  assert.equal(o.status, 201, o.text);
  assert.ok(!o.text.includes("00012345"), "no barcode in guest order view");
  assert.equal(o.json.companyId, undefined);
  const items = (await DB.query("SELECT variant_id, barcode, pack_label, pack_quantity, price::float, currency, vat_rate::float, sales_unit, price_tax_inclusion, vat_amount::float FROM order_items WHERE order_id = $1 ORDER BY id", [o.json.id])).rows;
  assert.deepEqual(items.map(i => [i.variant_id, i.barcode, i.pack_label, i.pack_quantity, i.price, i.currency, i.vat_rate, i.sales_unit, i.vat_amount]),
    [[setOf5, "00012345", "Set of 5", 5, 400, "SAR", 0, "حبة", 0], [setOf10, "00067890", "Set of 10", 10, 500, "SAR", 0, "حبة", 0]]);
  const ord = (await DB.query("SELECT total::float, vat_total::float, company_id, customer_user_id FROM orders WHERE id = $1", [o.json.id])).rows[0];
  assert.deepEqual([ord.total, ord.vat_total, ord.company_id, ord.customer_user_id], [1300, 0, null, null]);
  // Snapshot is immutable: changing the pack price later does not touch the order.
  await DB.query("UPDATE product_variants SET price = 999 WHERE id = $1", [setOf5]);
  assert.equal((await DB.query("SELECT price::float FROM order_items WHERE order_id = $1 AND variant_id = $2", [o.json.id, setOf5])).rows[0].price, 400);
  await DB.query("UPDATE product_variants SET price = 400 WHERE id = $1", [setOf5]);
  // Unsaleable pack is rejected at checkout even if it was in the cart.
  const sid2 = "sess-variant-bbbbbb";
  await call("/api/cart/items", { method: "POST", body: { sessionId: sid2, productId: gaugeId, variantId: setOf10, quantity: 1 } });
  await DB.query("UPDATE product_variants SET available_for_sale = false WHERE id = $1", [setOf10]);
  assert.equal((await checkout(sid2)).json.code, "variant_unavailable");
  await DB.query("UPDATE product_variants SET available_for_sale = true WHERE id = $1", [setOf10]);
});

test("tax: unspecified tax allows explicit catalog display but blocks checkout; exclusive VAT is added", async () => {
  const s = await login(A1, "10.0.1.2");
  taxedId = (await DB.query(`INSERT INTO products(name,name_en,name_ar,sku,price,currency,vat_rate,category_id,in_stock,stock_qty,status,image_url)
    VALUES('IT Taxed','IT Taxed','خاضع','IT-TX',900,'SAR',15,$1,true,10,'draft',$2) RETURNING id`, [categoryId, IMG])).rows[0].id;
  const display = await call(`/api/admin/products/${taxedId}/publish`, { method: "POST", cookie: s.cookie, csrf: s.csrf });
  assert.equal(display.status, 200);
  assert.ok(display.json.purchaseMissingFields.includes("taxInclusion"));
  assert.equal((await call(`/api/products/${taxedId}`)).json.purchasable, false);
  const sid = "sess-tax-aaaaaaaaa";
  await call("/api/cart/items", { method: "POST", body: { sessionId: sid, productId: taxedId, quantity: 1 } });
  const refused = await checkout(sid);
  assert.equal(refused.status, 400); assert.equal(refused.json.code, "tax_setup_required"); assert.match(refused.json.error, /Setup required/);
  assert.equal((await call(`/api/admin/products/${taxedId}`, { method: "PATCH", cookie: s.cookie, csrf: s.csrf, body: { priceTaxInclusion: "guess" } })).status, 400);
  assert.equal((await call(`/api/admin/products/${taxedId}`, { method: "PATCH", cookie: s.cookie, csrf: s.csrf, body: { priceTaxInclusion: "exclusive" } })).status, 200);
  const ok = await checkout(sid);
  assert.equal(ok.status, 201, ok.text);
  assert.deepEqual([ok.json.subtotal, ok.json.vatTotal, ok.json.total], [900, 135, 1035]);
  assert.ok((await DB.query("SELECT 1 FROM security_audit WHERE action = 'tax-inclusion-exclusive'")).rowCount);
});

test("ERP dry-run preview: payload from pack data and mapping, field errors, deterministic key, nothing sent", async () => {
  const s = await login(A2, "10.0.1.3");
  await DB.query(`INSERT INTO catalog_source_mappings(mapping_key,product_id,variant_id,source_system,source_file,source_row,source_barcode,mapping_status)
    VALUES('it:dg5',$1,$2,'smartlife','it.xlsx',8,'00012345','APPLIED')`, [gaugeId, setOf5]);
  const jobsBefore = (await DB.query("SELECT count(*)::int n FROM erp_sync_jobs")).rows[0].n;
  const body = { lines: [{ productId: gaugeId, variantId: setOf5, quantity: 2 }] };
  const a = await call("/api/admin/erp/preview", { method: "POST", cookie: s.cookie, csrf: s.csrf, body });
  assert.equal(a.status, 200, a.text);
  assert.equal(a.json.valid, true, JSON.stringify(a.json.errors)); assert.equal(a.json.sent, false);
  const line = a.json.payload.lines[0];
  assert.deepEqual([line.itemBarcode, line.pack.label, line.unit, line.unitPriceMinor, line.currency, line.vatRate, line.futuremed.variantId, line.mappingReference.key],
    ["00012345", "Set of 5", "حبة", 40000, "SAR", 0, setOf5, "it:dg5"]);
  const b = await call("/api/admin/erp/preview", { method: "POST", cookie: s.cookie, csrf: s.csrf, body });
  assert.equal(a.json.idempotencyKey, b.json.idempotencyKey);
  const bad = await call("/api/admin/erp/preview", { method: "POST", cookie: s.cookie, csrf: s.csrf, body: { lines: [{ productId: taxedId, variantId: setOf10, quantity: 1 }, { productId: gaugeId, variantId: setOf10, quantity: 1 }] } });
  assert.equal(bad.json.valid, false);
  const fields = bad.json.errors.map((e: any) => `${e.line}:${e.field}`);
  for (const f of ["1:variantId", "2:mapping"]) assert.ok(fields.includes(f), `${f} in ${fields}`);
  assert.equal((await DB.query("SELECT count(*)::int n FROM erp_sync_jobs")).rows[0].n, jobsBefore, "no queue rows");
  assert.equal((await call("/api/admin/erp/preview", { method: "POST", body })).status, 401);
});

test("coupons: edit, archive (not delete) and redemption report keep history intact", async () => {
  const s = await login(A1, "10.0.1.4");
  const c = await call("/api/admin/coupons", { method: "POST", cookie: s.cookie, csrf: s.csrf, body: { code: "EDIT-ME", campaignName: "Edit", kind: "fixed", value: 50 } });
  assert.equal(c.json.active, false);
  assert.equal((await call(`/api/admin/coupons/${c.json.id}`, { method: "PATCH", cookie: s.cookie, csrf: s.csrf, body: { value: 150, kind: "percent" } })).status, 400, "merged validation");
  assert.equal((await call(`/api/admin/coupons/${c.json.id}`, { method: "PATCH", cookie: s.cookie, csrf: s.csrf, body: { value: 75, campaignName: "Edited" } })).status, 200);
  assert.equal((await call(`/api/admin/coupons/${c.json.id}`, { method: "PATCH", cookie: s.cookie, csrf: s.csrf, body: { active: true } })).status, 400, "active not editable here");
  const welcome = (await DB.query("SELECT id FROM coupons WHERE code = 'WELCOME10'")).rows[0].id;
  assert.equal((await call(`/api/admin/coupons/${welcome}`, { method: "PATCH", cookie: s.cookie, csrf: s.csrf, body: { code: "RENAMED" } })).status, 409, "redeemed code immutable");
  const snapBefore = (await DB.query("SELECT snapshot FROM coupon_redemptions WHERE coupon_id = $1", [welcome])).rows;
  assert.equal((await call(`/api/admin/coupons/${welcome}/archive`, { method: "POST", cookie: s.cookie, csrf: s.csrf })).status, 200);
  assert.equal((await DB.query("SELECT count(*)::int n FROM coupons WHERE id = $1", [welcome])).rows[0].n, 1, "archived, not deleted");
  assert.deepEqual((await DB.query("SELECT snapshot FROM coupon_redemptions WHERE coupon_id = $1", [welcome])).rows, snapBefore);
  assert.equal((await call(`/api/admin/coupons/${welcome}/active`, { method: "PATCH", cookie: s.cookie, csrf: s.csrf, body: { active: true } })).status, 404, "archived cannot reactivate");
  assert.equal((await call(`/api/admin/coupons/${welcome}`, { method: "PATCH", cookie: s.cookie, csrf: s.csrf, body: { value: 5 } })).status, 409);
  assert.ok(!(await call("/api/admin/coupons", { cookie: s.cookie })).json.some((x: any) => x.id === welcome));
  const rep = await call("/api/admin/coupons/report", { cookie: s.cookie });
  const w = rep.json.rows.find((r: any) => r.code === "WELCOME10");
  assert.deepEqual([w.redemptions, w.qualifyingOrders, w.totalDiscount, w.campaignName], [1, 0, 200, "IT"]);
  const future = await call("/api/admin/coupons/report?from=2099-01-01&to=2099-12-31", { cookie: s.cookie });
  assert.equal(future.json.rows.find((r: any) => r.code === "WELCOME10").redemptions, 0);
  assert.equal((await call("/api/admin/coupons/report?from=2099-01-02&to=2099-01-01", { cookie: s.cookie })).status, 400);
  // An archived coupon is rejected at checkout.
  await DB.query("UPDATE coupons SET active = true, ends_at = NULL, usage_limit = NULL WHERE id = $1", [welcome]);
  await call("/api/cart/items", { method: "POST", body: { sessionId: "sess-archived-aaaa", productId, quantity: 1 } });
  assert.equal((await checkout("sess-archived-aaaa", { couponCodes: ["WELCOME10"] })).status, 400);
  await DB.query("UPDATE coupons SET active = false");
});

test("wallet: balance never negative; referral reward gated, once, idempotent, reversed on refund", async () => {
  const s = await login(A2, "10.0.1.5");
  const referrer = (await DB.query("INSERT INTO companies(name) VALUES('Referrer Co') RETURNING id")).rows[0].id;
  const referred = (await DB.query("INSERT INTO companies(name) VALUES('Referred Co') RETURNING id")).rows[0].id;
  const adj = (amount: number, key: string) => fetch(BASE + "/api/admin/wallet-adjustments", { method: "POST", headers: { "Content-Type": "application/json",
    Cookie: s.cookie, "x-csrf-token": s.csrf, Origin: ORIGIN, "idempotency-key": key }, body: JSON.stringify({ companyId: referrer, amount, note: "IT test" }) });
  assert.equal((await adj(-1, "it-negative-000000001")).status, 422, "cannot go below zero");
  assert.equal((await DB.query("SELECT count(*)::int n FROM wallet_ledger WHERE company_id = $1", [referrer])).rows[0].n, 0, "rejected op leaves no row");
  await DB.query("INSERT INTO referrals(referrer_company_id,referred_company_id,code) VALUES($1,$2,'REF-IT')", [referrer, referred]);
  await assert.rejects(DB.query("INSERT INTO referrals(referrer_company_id,referred_company_id,code) VALUES($1,$2,'REF-IT2')", [referrer, referred]), "duplicate referral");
  // A verified link (set directly here; no customer auth provider exists yet) ties an order to the referred company.
  const o = (await DB.query(`INSERT INTO orders(order_number,status,payment_status,total,subtotal,discount_total,customer_name,customer_email,customer_phone,shipping_address,company_id)
    VALUES('IT-REF-1','pending','unpaid',12000,12000,0,'x','x@example.com','0500000000','Riyadh',$1) RETURNING id`, [referred])).rows[0].id;
  const patch = (body: unknown) => call(`/api/admin/orders/${o}`, { method: "PATCH", cookie: s.cookie, csrf: s.csrf, body });
  assert.equal((await patch({ status: "pending", settled: true })).status, 400, "unpaid cannot settle");
  assert.equal((await patch({ status: "processing", paymentStatus: "paid", settled: true })).status, 200);
  assert.equal((await DB.query("SELECT count(*)::int n FROM wallet_ledger WHERE referral_id IS NOT NULL")).rows[0].n, 0, "disabled programme issues nothing");
  await DB.query("UPDATE referral_settings SET enabled = true, reward_sar = 500, threshold_sar = 10000");
  await patch({ status: "processing" });
  await patch({ status: "processing" });
  assert.deepEqual((await DB.query("SELECT kind, amount::float FROM wallet_ledger WHERE referral_id IS NOT NULL")).rows, [{ kind: "referral_credit", amount: 500 }], "credited once");
  assert.equal((await adj(-400, "it-spend-0000000001")).status, 201);
  assert.equal((await patch({ status: "processing", refundedAmount: 5000 })).status, 200);
  assert.equal((await patch({ status: "processing", refundedAmount: 4000 })).status, 400, "refund cannot decrease");
  const ledger = (await DB.query("SELECT kind, amount::float FROM wallet_ledger WHERE company_id = $1 ORDER BY id", [referrer])).rows;
  assert.deepEqual(ledger.map(l => l.kind), ["referral_credit", "adjustment", "reversal"]);
  assert.equal(ledger[2].amount, -100, "reversal capped at balance");
  assert.equal((await DB.query("SELECT sum(amount)::float b FROM wallet_ledger WHERE company_id = $1", [referrer])).rows[0].b, 0);
  await patch({ status: "processing" });
  assert.equal((await DB.query("SELECT count(*)::int n FROM wallet_ledger WHERE kind = 'reversal'")).rows[0].n, 1, "reversal once");
  assert.equal((await DB.query("SELECT status FROM referrals WHERE referred_company_id = $1", [referred])).rows[0].status, "reversed");
  await DB.query("UPDATE referral_settings SET enabled = false");
});

// One shared session for the gap-closure tests: the global login cap (30/min) is part of what is under test elsewhere.
let gapSession: { cookie: string; csrf: string } | null = null;
const gapLogin = async () => (gapSession ??= await login(A2, "10.0.2.9"));
const quote = (sid: string, couponCodes: string[] = []) => call("/api/checkout/quote", { method: "POST", body: { sessionId: sid, couponCodes } });

test("totals: one server calculator for quote and order; coupon before VAT; 0% shows 0; undecided tax blocks", async () => {
  const s = await gapLogin();
  const c = await call("/api/admin/coupons", { method: "POST", cookie: s.cookie, csrf: s.csrf, body: { code: "TOTALS10", campaignName: "Totals", kind: "percent", value: 10 } });
  assert.equal(c.status, 201, c.text); assert.equal(c.json.active, false, "created inactive");
  await call(`/api/admin/coupons/${c.json.id}/active`, { method: "PATCH", cookie: s.cookie, csrf: s.csrf, body: { active: true } });
  const sid = "sess-totals-aaaaaa";
  await call("/api/cart/items", { method: "POST", body: { sessionId: sid, productId: taxedId, quantity: 1 } });
  await call("/api/cart/items", { method: "POST", body: { sessionId: sid, productId, quantity: 1 } });
  const q = await quote(sid, ["totals10"]);
  assert.equal(q.status, 200, q.text);
  // 900 (15% exclusive) + 1000 (0%), 10% off before tax: VAT = 15% × (900 − 90) = 121.50.
  assert.deepEqual([q.json.subtotal, q.json.discountTotal, q.json.taxableBase, q.json.vatTotal, q.json.shipping, q.json.total, q.json.canSubmit],
    [1900, 190, 1710, 121.5, null, 1831.5, true]);
  assert.deepEqual(q.json.lines.map((l: any) => [l.vatRate, l.discount, l.vatAmount, l.lineTotal]), [[15, 90, 121.5, 931.5], [0, 100, 0, 900]]);
  assert.equal((await quote(sid, ["NOPE-CODE"])).json.couponError, "unknown");
  assert.equal((await quote(sid, ["bad code!"])).status, 400);
  assert.equal((await quote("sess-empty-zzzzzz")).json.canSubmit, false);
  // Undecided treatment: quote shows a setup-required state, order refuses.
  await DB.query("UPDATE products SET price_tax_inclusion = 'unspecified' WHERE id = $1", [taxedId]);
  const blocked = await quote(sid);
  assert.deepEqual([blocked.json.taxSetupRequired, blocked.json.canSubmit, blocked.json.vatTotal], [true, false, 0]);
  assert.equal((await checkout(sid)).json.code, "tax_setup_required");
  await DB.query("UPDATE products SET price_tax_inclusion = 'exclusive' WHERE id = $1", [taxedId]);
  const o = await checkout(sid, { couponCodes: ["TOTALS10"] });
  assert.equal(o.status, 201, o.text);
  assert.deepEqual([o.json.subtotal, o.json.discountTotal, o.json.taxableBase, o.json.vatTotal, o.json.shippingTotal, o.json.total],
    [1900, 190, 1710, 121.5, null, 1831.5], "order snapshot equals quote");
  assert.deepEqual(o.json.items.map((i: any) => [i.discountAmount, i.lineTotal]), [[90, 931.5], [100, 900]]);
  // Snapshot is immutable when the coupon or price later changes.
  await DB.query("UPDATE coupons SET value = 50 WHERE code = 'TOTALS10'");
  await DB.query("UPDATE products SET price = 1 WHERE id = $1", [taxedId]);
  const again = (await call(`/api/orders/${o.json.id}?sessionId=${sid}`)).json;
  assert.deepEqual([again.total, again.discountTotal, again.items[0].lineTotal], [1831.5, 190, 931.5]);
  await DB.query("UPDATE products SET price = 900 WHERE id = $1", [taxedId]);
  const html = (await call(`/api/orders/${o.json.id}/invoice?sessionId=${sid}&lang=en`)).text;
  for (const needle of ["UNPAID PROFORMA", "Subtotal", "Discount", "Taxable base", "15%", "0%"]) assert.ok(html.includes(needle), needle);
  // 0% only cart shows 0 VAT, not "unknown".
  const z = "sess-zero-vat-aaaa";
  await call("/api/cart/items", { method: "POST", body: { sessionId: z, productId, quantity: 2 } });
  const zq = (await quote(z)).json;
  assert.deepEqual([zq.vatTotal, zq.lines[0].vatRate, zq.total, zq.canSubmit], [0, 0, 2000, true]);
  await DB.query("UPDATE coupons SET active = false");
});

test("owner decision: Smart Life prices are VAT-exclusive; VAT added once on the discounted base", async () => {
  const mk = async (name: string, price: number | null, vat: number | null) => (await DB.query(`INSERT INTO products(name,name_en,name_ar,sku,price,currency,vat_rate,price_tax_inclusion,category_id,in_stock,stock_qty,status,image_url)
    VALUES($1,$1,$1,$1,$2,'SAR',$3,'exclusive',$4,true,10,'published',$5) RETURNING id`, [name, price, vat, categoryId, IMG])).rows[0].id;
  const cryo = await mk("IT-VAT15", 800, 15), goggles = await mk("IT-VAT0", 750, 0), unknown = await mk("IT-VATNULL", 640, null);
  const one = async (sid: string, lines: [number, number][], coupons: string[] = []) => {
    for (const [pid, qty] of lines) await call("/api/cart/items", { method: "POST", body: { sessionId: sid, productId: pid, quantity: qty } });
    return { q: (await quote(sid, coupons)).json, o: await checkout(sid, coupons.length ? { couponCodes: coupons } : {}) };
  };
  const sums = (j: any) => [j.subtotal, j.discountTotal, j.taxableBase, j.vatTotal, j.total];
  // 15% exclusive: 800 → 120 VAT → 920 before shipping.
  const a = await one("sess-vat15-aaaaaa", [[cryo, 1]]);
  assert.deepEqual(sums(a.q), [800, 0, 800, 120, 920]); assert.equal(a.q.shipping, null);
  assert.equal(a.o.status, 201, a.o.text);
  assert.deepEqual(sums(a.o.json), [800, 0, 800, 120, 920], "order equals quote");
  assert.deepEqual([a.o.json.items[0].vatRate, a.o.json.items[0].priceTaxInclusion, a.o.json.items[0].vatAmount, a.o.json.items[0].lineTotal], [15, "exclusive", 120, 920]);
  const inv = (await call(`/api/orders/${a.o.json.id}/invoice?sessionId=sess-vat15-aaaaaa&lang=en`)).text;
  for (const n of ["800.00", "120.00", "920.00", "15%", "Excl.", "Taxable base", "UNPAID PROFORMA"]) assert.ok(inv.includes(n), n);
  assert.ok(!inv.includes("1058.00") && !inv.includes("138.00"), "VAT not added twice");
  // 0% exclusive: 750 → 0 → 750.
  const b = await one("sess-vat0-aaaaaaa", [[goggles, 1]]);
  assert.deepEqual(sums(b.q), [750, 0, 750, 0, 750]); assert.deepEqual(sums(b.o.json), [750, 0, 750, 0, 750]);
  // Discount before VAT on a mixed cart: 10% off 1550 → base 1395; VAT = 15% × 720 = 108; total 1503.
  const s = await gapLogin();
  const c = await call("/api/admin/coupons", { method: "POST", cookie: s.cookie, csrf: s.csrf, body: { code: "VATTEN", campaignName: "VAT", kind: "percent", value: 10 } });
  await call(`/api/admin/coupons/${c.json.id}/active`, { method: "PATCH", cookie: s.cookie, csrf: s.csrf, body: { active: true } });
  const d = await one("sess-vatdisc-aaaa", [[cryo, 1], [goggles, 1]], ["VATTEN"]);
  assert.deepEqual(sums(d.q), [1550, 155, 1395, 108, 1503]);
  assert.equal(d.o.status, 201, d.o.text);
  assert.deepEqual(sums(d.o.json), [1550, 155, 1395, 108, 1503]);
  assert.deepEqual(d.o.json.items.map((i: any) => [i.discountAmount, i.vatAmount, i.lineTotal]), [[80, 108, 828], [75, 0, 675]]);
  // No double taxation: total = taxable base + VAT, and line totals add up to the total.
  for (const j of [a.o.json, b.o.json, d.o.json]) {
    assert.equal(j.total, Math.round((j.taxableBase + j.vatTotal) * 100) / 100);
    assert.equal(j.items.reduce((t: number, i: any) => t + i.lineTotal, 0), j.total);
  }
  const row = (await DB.query("SELECT taxable_base::float tb, vat_total::float v, total::float t FROM orders WHERE id = $1", [d.o.json.id])).rows[0];
  assert.deepEqual([row.tb, row.v, row.t], [1395, 108, 1503]);
  // Snapshot survives later product edits.
  await DB.query("UPDATE products SET vat_rate = 0, price_tax_inclusion = 'inclusive', price = 1 WHERE id = $1", [cryo]);
  const snap = (await call(`/api/orders/${d.o.json.id}?sessionId=sess-vatdisc-aaaa`)).json;
  assert.deepEqual([snap.items[0].vatRate, snap.items[0].priceTaxInclusion, snap.vatTotal, snap.total], [15, "exclusive", 108, 1503]);
  await DB.query("UPDATE coupons SET active = false");
  // NULL VAT is never treated as 0%: quote flags setup-required, order is refused.
  const n = await one("sess-vatnull-aaaa", [[unknown, 1]]);
  assert.deepEqual([n.q.taxSetupRequired, n.q.canSubmit], [true, false]);
  assert.equal(n.o.status, 400); assert.equal(n.o.json.code, "tax_setup_required");
  assert.match(n.o.json.error, /VAT rate unknown|Setup required/i);
  assert.equal((await DB.query("SELECT count(*)::int n FROM orders WHERE session_id = 'sess-vatnull-aaaa'")).rows[0].n, 0);
});

test("admin invoices: proforma vs paid-pending-ERP, filters, never a tax invoice; admin only", async () => {
  const s = await gapLogin();
  assert.equal((await call("/api/admin/invoices")).status, 401);
  const all = await call("/api/admin/invoices", { cookie: s.cookie });
  assert.equal(all.status, 200); assert.ok(all.json.length > 0);
  assert.ok(all.json.every((r: any) => r.isTaxInvoice === false));
  assert.ok(all.json.every((r: any) => r.documentType === (r.paymentStatus === "paid" ? "tax_invoice_pending_erp" : "proforma")));
  const paid = await call("/api/admin/invoices?status=tax_invoice_pending_erp", { cookie: s.cookie });
  assert.ok(paid.json.length > 0 && paid.json.every((r: any) => r.paymentStatus === "paid"));
  const one = all.json[0];
  const byOrder = await call(`/api/admin/invoices?order=${encodeURIComponent(one.orderNumber)}`, { cookie: s.cookie });
  assert.deepEqual(byOrder.json.map((r: any) => r.orderId), [one.orderId]);
  assert.equal((await call("/api/admin/invoices?customer=nobody-matches-this", { cookie: s.cookie })).json.length, 0);
  assert.equal((await call("/api/admin/invoices?from=2099-01-01", { cookie: s.cookie })).json.length, 0);
  assert.equal((await call("/api/admin/invoices?from=2099-01-02&to=2099-01-01", { cookie: s.cookie })).status, 400);
  assert.equal((await call("/api/admin/invoices?status=tax_invoice", { cookie: s.cookie })).status, 400);
  const d = await call(`/api/admin/invoices/${one.orderId}`, { cookie: s.cookie });
  assert.equal(d.status, 200); assert.equal(d.json.isTaxInvoice, false); assert.ok(Array.isArray(d.json.items));
});

test("admin inventory: NULL stock is unknown (never 0); packs are not synced; barcode shown", async () => {
  const s = await gapLogin();
  const nullStock = (await DB.query(`INSERT INTO products(name,name_en,status,category_id,stock_qty) VALUES('IT NoStock','IT NoStock','draft',$1,NULL) RETURNING id`, [categoryId])).rows[0].id;
  const r = await call("/api/admin/inventory", { cookie: s.cookie });
  assert.equal(r.status, 200);
  assert.deepEqual([r.json.source.connected, r.json.syncState], [false, "not_synced"]);
  const row = r.json.rows.find((x: any) => x.productId === nullStock);
  assert.deepEqual([row.stockQty, row.stockState], [null, "unknown"]);
  const pack = r.json.rows.find((x: any) => x.variantId === setOf5);
  assert.deepEqual([pack.barcode, pack.stockState, pack.syncState], ["00012345", "unknown", "not_synced"]);
  assert.equal((await call("/api/admin/inventory")).status, 401);
});

test("warranty: nothing public until an Admin approves owner-provided terms", async () => {
  const s = await gapLogin();
  assert.deepEqual((await call("/api/warranty")).json, []);
  const body = { brand: "IT Brand", scope: "IT scope", termsAr: "نص اختبار فقط", termsEn: "Test-only text" };
  const c = await call("/api/admin/warranty", { method: "POST", cookie: s.cookie, csrf: s.csrf, body });
  assert.equal(c.status, 201);
  assert.deepEqual((await call("/api/warranty")).json, [], "draft stays private");
  assert.equal((await call(`/api/admin/warranty/${c.json.id}`, { method: "PATCH", cookie: s.cookie, csrf: s.csrf, body: { approved: true } })).status, 200);
  assert.equal((await call("/api/warranty")).json.length, 1);
  await call(`/api/admin/warranty/${c.json.id}`, { method: "PATCH", cookie: s.cookie, csrf: s.csrf, body: { approved: false } });
  assert.deepEqual((await call("/api/warranty")).json, []);
  assert.equal((await call("/api/admin/warranty", { method: "POST", body })).status, 401);
  assert.equal((await call("/api/admin/warranty", { method: "POST", cookie: s.cookie, csrf: s.csrf, body: { ...body, extra: 1 } })).status, 400);
});

test("ERP outbox: blocked vs previewed, idempotent enqueue, retry simulator, reconciliation; nothing sent", async () => {
  const s = await gapLogin();
  const post = (p: string, body: unknown) => call(p, { method: "POST", cookie: s.cookie, csrf: s.csrf, body });
  const sidOk = "sess-outbox-aaaaaa";
  await call("/api/cart/items", { method: "POST", body: { sessionId: sidOk, productId: gaugeId, variantId: setOf5, quantity: 2 } });
  const okOrder = (await checkout(sidOk)).json.id;
  const sidBad = "sess-outbox-bbbbbb";
  await call("/api/cart/items", { method: "POST", body: { sessionId: sidBad, productId: gaugeId, variantId: setOf10, quantity: 1 } });
  const badOrder = (await checkout(sidBad)).json.id;
  const ok = await post("/api/admin/erp/outbox", { orderId: okOrder });
  assert.equal(ok.status, 201, ok.text); assert.equal(ok.json.job.status, "previewed");
  const dup = await post("/api/admin/erp/outbox", { orderId: okOrder });
  assert.deepEqual([dup.status, dup.json.created, dup.json.job.id], [200, false, ok.json.job.id]);
  const bad = await post("/api/admin/erp/outbox", { orderId: badOrder });
  assert.equal(bad.json.job.status, "blocked"); assert.match(bad.json.job.last_error, /mapping/);
  assert.equal((await post(`/api/admin/erp/outbox/${bad.json.job.id}/simulate`, { outcome: "ack" })).status, 409, "blocked cannot be attempted");
  const id = ok.json.job.id;
  const t1 = await post(`/api/admin/erp/outbox/${id}/simulate`, { outcome: "transient_error" });
  assert.deepEqual([t1.json.job.status, t1.json.job.attempts, t1.json.sent], ["retryable", 1, false]);
  assert.ok(t1.json.job.next_attempt_at);
  assert.equal((await post(`/api/admin/erp/outbox/${id}/simulate`, { outcome: "ack" })).json.code, "too_early");
  const acked = await post(`/api/admin/erp/outbox/${id}/simulate?force=1`, { outcome: "ack" });
  assert.equal(acked.json.job.status, "previewed"); assert.equal(acked.json.job.ack.simulated, true);
  // A second order with a tampered ack must fail reconciliation.
  const sid3 = "sess-outbox-cccccc";
  await call("/api/cart/items", { method: "POST", body: { sessionId: sid3, productId: gaugeId, variantId: setOf5, quantity: 1 } });
  const o3 = (await checkout(sid3)).json.id;
  const j3 = (await post("/api/admin/erp/outbox", { orderId: o3 })).json.job.id;
  await post(`/api/admin/erp/outbox/${j3}/simulate`, { outcome: "ack_mismatch" });
  assert.equal((await post("/api/admin/erp/reconcile", {})).status, 400, "explicit confirmation required");
  const rep = await post("/api/admin/erp/reconcile", { confirm: true });
  assert.deepEqual([rep.json.checked, rep.json.reconciled, rep.json.sent], [2, 1, false]);
  const st = (await DB.query("SELECT id, status FROM erp_sync_jobs WHERE id = ANY($1) ORDER BY id", [[id, j3]])).rows.map(r => r.status);
  assert.deepEqual(st, ["reconciled", "failed"]);
  assert.equal((await post(`/api/admin/erp/outbox/${id}/simulate`, { outcome: "ack" })).status, 409, "reconciled is terminal");
  assert.equal((await call("/api/admin/erp/jobs", { cookie: s.cookie })).json.status.connected, false);
  assert.equal((await call("/api/admin/erp/outbox", { method: "POST", body: { orderId: okOrder } })).status, 401);
});

test("wallet redemption: verified identity only, concurrent-safe, idempotent, reversible, never negative", async () => {
  process.env.DATABASE_URL = process.env.IT_DATABASE_URL;
  const w = await import("../src/lib/wallet");
  const co = (await DB.query("INSERT INTO companies(name) VALUES('Redeem Co') RETURNING id")).rows[0].id;
  const order = (await DB.query(`INSERT INTO orders(order_number,status,payment_status,total,subtotal,discount_total,customer_name,customer_email,customer_phone,shipping_address,company_id)
    VALUES('IT-RED-1','pending','unpaid',1000,1000,0,'x','x@example.com','0500000000','Riyadh',$1) RETURNING id`, [co])).rows[0].id;
  await w.withTransaction(c => w.appendLedger(c, { companyId: co, kind: "adjustment", amount: 100, idempotencyKey: "it-red-seed-0001" }));
  const verified = { verified: true, companyId: co };
  await assert.rejects(w.withTransaction(c => w.redeemForOrder(c, { verified: false, companyId: null }, { orderId: order, amount: 10, idempotencyKey: "it-red-guest" })),
    (e: any) => e.code === "identity_required", "guests cannot redeem");
  const other = (await DB.query("INSERT INTO companies(name) VALUES('Other Co') RETURNING id")).rows[0].id;
  await assert.rejects(w.withTransaction(c => w.redeemForOrder(c, { verified: true, companyId: other }, { orderId: order, amount: 10, idempotencyKey: "it-red-other" })),
    (e: any) => e.code === "order_not_owned");
  // Five concurrent 30 SAR redemptions against a 100 SAR balance: exactly three succeed.
  const results = await Promise.allSettled([1, 2, 3, 4, 5].map(i =>
    w.withTransaction(c => w.redeemForOrder(c, verified, { orderId: order, amount: 30, idempotencyKey: `it-red-${i}` }))));
  assert.equal(results.filter(r => r.status === "fulfilled").length, 3);
  assert.ok(results.filter(r => r.status === "rejected").every((r: any) => r.reason.code === "insufficient_balance"));
  const bal = async () => (await DB.query("SELECT sum(amount)::float b FROM wallet_ledger WHERE company_id = $1", [co])).rows[0].b;
  assert.equal(await bal(), 10);
  const winner = results.findIndex(r => r.status === "fulfilled") + 1;
  const again = await w.withTransaction(c => w.redeemForOrder(c, verified, { orderId: order, amount: 30, idempotencyKey: `it-red-${winner}` }));
  assert.equal(again.created, false, "idempotent retry");
  assert.equal(await bal(), 10);
  assert.equal((await DB.query("SELECT wallet_applied::float a FROM orders WHERE id = $1", [order])).rows[0].a, 90);
  // Cancellation event returns the credit exactly once.
  await DB.query("UPDATE orders SET status = 'cancelled' WHERE id = $1", [order]);
  const ev = await w.withTransaction(c => w.handleSettlementEvent(c, order, "cancelled"));
  assert.deepEqual(ev.redemption, { created: true, amount: 90 });
  assert.equal((await w.withTransaction(c => w.handleSettlementEvent(c, order, "cancelled"))).redemption!.created, false);
  assert.equal(await bal(), 100);
  await assert.rejects(w.withTransaction(c => w.redeemForOrder(c, verified, { orderId: order, amount: 5, idempotencyKey: "it-red-after-cancel" })),
    (e: any) => e.code === "order_not_redeemable");
  const neg = (await DB.query("SELECT count(*)::int n FROM (SELECT company_id, sum(amount) OVER (PARTITION BY company_id ORDER BY id) s FROM wallet_ledger) x WHERE s < 0")).rows[0].n;
  assert.equal(neg, 0, "running balance never negative");
  assert.equal((await call("/api/wallet/redeem", { method: "POST", body: { orderId: order, amount: 1 } })).status, 404, "no guest route");
  // Customer history foundation: verified identity only; claimed guest orders included; other companies excluded.
  const guest = (await DB.query(`INSERT INTO orders(order_number,status,payment_status,total,subtotal,discount_total,customer_name,customer_email,customer_phone,shipping_address)
    VALUES('IT-CLAIM-1','pending','unpaid',50,50,0,'x','x@example.com','0500000000','Riyadh') RETURNING id`)).rows[0].id;
  await DB.query("INSERT INTO order_claims(order_id, company_id, method) VALUES($1,$2,'admin')", [guest, co]);
  await assert.rejects(w.withTransaction(c => w.orderHistoryForCompany(c, { verified: false, companyId: co })), (e: any) => e.code === "identity_required");
  const hist = await w.withTransaction(c => w.orderHistoryForCompany(c, verified));
  assert.deepEqual(hist.map(h => [h.id, h.claimed]), [[guest, true], [order, false]]);
  assert.deepEqual(await w.withTransaction(c => w.orderHistoryForCompany(c, { verified: true, companyId: other })), []);
  assert.equal((await call("/api/customer/orders")).status, 404, "no customer history route until OTP exists");
});

test("referral pipeline: disabled issues nothing; enabled credits once; self/duplicate rejected; no customer codes", async () => {
  const w = await import("../src/lib/wallet");
  const a = (await DB.query("INSERT INTO companies(name) VALUES('Ref A') RETURNING id")).rows[0].id;
  const b = (await DB.query("INSERT INTO companies(name) VALUES('Ref B') RETURNING id")).rows[0].id;
  await assert.rejects(DB.query("INSERT INTO referrals(referrer_company_id,referred_company_id,code) VALUES($1,$1,'SELF')", [a]), "self referral");
  await DB.query("INSERT INTO referrals(referrer_company_id,referred_company_id,code) VALUES($1,$2,'IT-PIPE')", [a, b]);
  await assert.rejects(DB.query("INSERT INTO referrals(referrer_company_id,referred_company_id,code) VALUES($1,$2,'IT-PIPE2')", [a, b]), "duplicate");
  const o = (await DB.query(`INSERT INTO orders(order_number,status,payment_status,total,subtotal,discount_total,customer_name,customer_email,customer_phone,shipping_address,company_id,settled_at)
    VALUES('IT-PIPE-1','processing','paid',20000,20000,0,'x','x@example.com','0500000000','Riyadh',$1,now()) RETURNING id`, [b])).rows[0].id;
  await DB.query("UPDATE referral_settings SET enabled = false, reward_sar = 300, threshold_sar = 10000");
  assert.equal((await w.withTransaction(c => w.handleSettlementEvent(c, o, "settled"))).referral.kind, "disabled");
  assert.equal((await DB.query("SELECT count(*)::int n FROM wallet_ledger WHERE company_id = $1", [a])).rows[0].n, 0);
  await DB.query("UPDATE referral_settings SET enabled = true");
  const kinds = [];
  for (const ev of ["settled", "payment_confirmed", "status_changed"] as const) kinds.push((await w.withTransaction(c => w.handleSettlementEvent(c, o, ev))).referral.kind);
  assert.deepEqual(kinds, ["credited", "none", "none"]);
  assert.deepEqual((await DB.query("SELECT kind, amount::float FROM wallet_ledger WHERE company_id = $1", [a])).rows, [{ kind: "referral_credit", amount: 300 }]);
  await DB.query("UPDATE referral_settings SET enabled = false");
  const pub = await call("/api/referrals/my-code");
  assert.equal(pub.status, 404, "no customer referral code endpoint");
  await (await import("@workspace/db")).pool.end();
});

// ---------------------------------------------------------------- Super Admin catalogue: create, archive, prices, uploads
const PNG_1PX = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==", "base64");
function glb(json: object): Buffer {
  let text = JSON.stringify(json);
  while (text.length % 4) text += " ";
  const chunk = Buffer.from(text, "utf8");
  const out = Buffer.alloc(20 + chunk.length);
  out.write("glTF", 0, "latin1"); out.writeUInt32LE(2, 4); out.writeUInt32LE(out.length, 8);
  out.writeUInt32LE(chunk.length, 12); out.write("JSON", 16, "latin1"); chunk.copy(out, 20);
  return out;
}
async function upload(id: number, body: Buffer, s: { cookie: string; csrf: string }, name = "fixture.png") {
  const res = await fetch(`${BASE}/api/admin/products/${id}/media-files?filename=${encodeURIComponent(name)}`, { method: "POST",
    headers: { "Content-Type": "application/octet-stream", Cookie: s.cookie, "x-csrf-token": s.csrf, Origin: ORIGIN, "X-Forwarded-For": "10.0.2.1" }, body });
  const text = await res.text();
  let json: any = null; try { json = JSON.parse(text); } catch { /* not json */ }
  return { status: res.status, json, text };
}

let catalogSession: { cookie: string; csrf: string } | null = null; // one shared login (login rate limit)
test("super admin: create draft, manual price with history, archive/restore, publish blocked while archived", async () => {
  const s = catalogSession = await login(A1, "10.0.2.1");
  const created = await call("/api/admin/products", { method: "POST", cookie: s.cookie, csrf: s.csrf, body: { nameAr: "منتج تجريبي", nameEn: "IT Admin Fixture", categoryId } });
  assert.equal(created.status, 201, created.text);
  const id = created.json.id;
  assert.equal(created.json.status, "draft");
  assert.equal(created.json.priceTaxInclusion, "unspecified");
  const priced = await call(`/api/admin/products/${id}/price`, { method: "PATCH", cookie: s.cookie, csrf: s.csrf, body: { price: 123.456, note: "fixture" } });
  assert.equal(priced.status, 200, priced.text);
  assert.equal(priced.json.price, 123.46);
  assert.equal(priced.json.priceTaxInclusion, "exclusive", "admin prices are VAT-exclusive");
  assert.equal(priced.json.vatRate ?? null, null, "VAT rate is never guessed");
  assert.equal((await call(`/api/admin/products/${id}/price`, { method: "PATCH", cookie: s.cookie, csrf: s.csrf, body: { price: -1 } })).status, 400);
  await call(`/api/admin/products/${id}/price`, { method: "PATCH", cookie: s.cookie, csrf: s.csrf, body: { price: 150 } });
  const hist = await call(`/api/admin/products/${id}/price-history`, { cookie: s.cookie });
  assert.equal(hist.status, 200);
  assert.deepEqual(hist.json.map((h: any) => [h.oldPrice, h.newPrice]), [[123.46, 150], [null, 123.46]]);
  assert.equal(hist.json[1].note, "fixture");
  assert.equal(hist.json[0].adminEmail, A1.email.trim().toLowerCase());
  assert.equal((await call(`/api/admin/products/${id}/price-history`)).status, 401);
  assert.equal((await call(`/api/admin/products/${id}/price`, { method: "PATCH", cookie: s.cookie, body: { price: 1 } })).status, 403, "CSRF required");

  // pack price: parent price refused, pack price recorded with the pack label
  const v = (await DB.query("INSERT INTO product_variants(product_id,pack_label,pack_quantity,sort_order) VALUES($1,'IT Pack',3,1) RETURNING id", [id])).rows[0].id;
  assert.equal((await call(`/api/admin/products/${id}/price`, { method: "PATCH", cookie: s.cookie, csrf: s.csrf, body: { price: 10 } })).status, 422);
  const vp = await call(`/api/admin/variants/${v}/price`, { method: "PATCH", cookie: s.cookie, csrf: s.csrf, body: { price: 99 } });
  assert.equal(vp.status, 200, vp.text);
  const h2 = (await call(`/api/admin/products/${id}/price-history`, { cookie: s.cookie })).json;
  assert.equal(h2[0].packLabel, "IT Pack"); assert.equal(h2[0].newPrice, 99);

  const arch = await call(`/api/admin/products/${id}/archive`, { method: "POST", cookie: s.cookie, csrf: s.csrf });
  assert.equal(arch.status, 200); assert.equal(arch.json.status, "archived");
  const pub = await call(`/api/admin/products/${id}/publish`, { method: "POST", cookie: s.cookie, csrf: s.csrf });
  assert.ok(pub.status >= 400 && pub.status < 500, "archived product cannot be published");
  assert.equal((await call(`/api/products/${id}`)).status, 404);
  const back = await call(`/api/admin/products/${id}/restore`, { method: "POST", cookie: s.cookie, csrf: s.csrf });
  assert.equal(back.status, 200); assert.equal(back.json.status, "draft");
  const audits = (await DB.query("SELECT action FROM security_audit WHERE resource = $1 ORDER BY id", [`product:${id}`])).rows.map(r => r.action);
  for (const a of ["price-change", "product-archive", "product-restore"]) assert.ok(audits.includes(a), a);
  await call(`/api/admin/products/${id}`, { method: "DELETE", cookie: s.cookie, csrf: s.csrf });
  assert.equal((await DB.query("SELECT count(*)::int n FROM products WHERE id = $1", [id])).rows[0].n, 0, "fixture removed");
});

test("super admin uploads: images and GLB are draft and admin-only until published; validation; replace/remove cleans files", async () => {
  const s = catalogSession!;
  const legacy = "/product-images/batch-1/05-distance-gauges-20-22-24mm-gentle-pro.png";
  const id = (await DB.query(`INSERT INTO products(name,name_en,name_ar,sku,price,currency,category_id,in_stock,stock_qty,status,image_url,vat_rate,price_tax_inclusion)
    VALUES('IT Upload','IT Upload','رفع','IT-UP',10,'SAR',$1,true,5,'draft',$2,0,'exclusive') RETURNING id`, [categoryId, legacy])).rows[0].id;
  assert.equal((await upload(id, PNG_1PX, { cookie: "", csrf: "" })).status, 401);
  assert.equal((await upload(id, Buffer.from("<svg onload=alert(1)>"), s, "x.svg")).status, 415, "SVG/unknown rejected");
  const up = await upload(id, PNG_1PX, s);
  assert.equal(up.status, 201, up.text);
  const imgs = up.json.media.filter((m: any) => m.type === "image");
  assert.equal(imgs[0].url, legacy, "legacy image preserved first");
  const fileUrl = imgs.find((m: any) => m.url.startsWith("/api/media-files/")).url;
  assert.equal(imgs.find((m: any) => m.url === fileUrl).publication, "draft");
  assert.equal((await fetch(BASE + fileUrl)).status, 404, "draft file hidden from the public");
  const asAdmin = await fetch(BASE + fileUrl, { headers: { Cookie: s.cookie } });
  assert.equal(asAdmin.status, 200); assert.equal(asAdmin.headers.get("content-type"), "image/png");
  assert.equal(asAdmin.headers.get("x-content-type-options"), "nosniff");
  assert.match(asAdmin.headers.get("cache-control") ?? "", /no-store/);

  assert.equal((await upload(id, glb({ asset: { version: "2.0" }, meshes: [{}], buffers: [{ uri: "https://evil.example/x.bin", byteLength: 4 }] }), s, "m.glb")).status, 415, "external URI rejected");
  assert.equal((await upload(id, glb({ asset: { version: "2.0" }, meshes: [{}], extensionsRequired: ["KHR_draco_mesh_compression"] }), s, "m.glb")).status, 415, "Draco rejected");
  const m1 = await upload(id, glb({ asset: { version: "2.0" }, meshes: [{ primitives: [] }] }), s, "m1.glb");
  assert.equal(m1.status, 201, m1.text);
  const m2 = await upload(id, glb({ asset: { version: "2.0", generator: "second" }, meshes: [{ primitives: [] }] }), s, "m2.glb");
  const models = m2.json.media.filter((m: any) => m.type === "model");
  assert.equal(models.length, 1, "a new GLB replaces the previous model");
  assert.equal((await fetch(BASE + models[0].url, { headers: { Cookie: s.cookie } })).status, 200, "replacement GLB file is kept");
  assert.equal((await fetch(BASE + m1.json.media.find((m: any) => m.type === "model").url, { headers: { Cookie: s.cookie } })).status, 404, "previous GLB file removed");
  const filesBefore = (await DB.query("SELECT count(*)::int n FROM media_files")).rows[0].n;

  // Publish the image + model with the product, then the public can load them; draft media stays hidden.
  const media = up.json.media.filter((m: any) => m.type === "image").map((m: any, i: number) => ({ type: "image", url: m.url, primary: i === 0, alt: null, publication: "published", order: i }));
  media.push({ type: "model", url: models[0].url, primary: false, alt: "m2", publication: "published", order: media.length });
  assert.equal((await call(`/api/admin/products/${id}`, { method: "PATCH", cookie: s.cookie, csrf: s.csrf, body: { media } })).status, 200);
  assert.equal((await call(`/api/admin/products/${id}/publish`, { method: "POST", cookie: s.cookie, csrf: s.csrf })).status, 200);
  const pubFile = await fetch(BASE + fileUrl);
  assert.equal(pubFile.status, 200); assert.match(pubFile.headers.get("cache-control") ?? "", /public/);
  assert.equal((await fetch(BASE + models[0].url)).status, 200);
  const detail = (await call(`/api/products/${id}`)).json;
  assert.ok(detail.media.some((m: any) => m.type === "model" && m.publication === "published"));

  // Remove the uploaded image and model → their files are deleted.
  const onlyLegacy = [{ type: "image", url: legacy, primary: true, alt: null, publication: "published", order: 0 }];
  assert.equal((await call(`/api/admin/products/${id}`, { method: "PATCH", cookie: s.cookie, csrf: s.csrf, body: { media: onlyLegacy } })).status, 200);
  const filesAfter = (await DB.query("SELECT count(*)::int n FROM media_files")).rows[0].n;
  assert.equal(filesAfter, filesBefore - 2, "orphaned files removed");
  assert.equal((await fetch(BASE + fileUrl)).status, 404);

  await call(`/api/admin/products/${id}/unpublish`, { method: "POST", cookie: s.cookie, csrf: s.csrf });
  await call(`/api/admin/products/${id}`, { method: "DELETE", cookie: s.cookie, csrf: s.csrf });
  assert.equal((await DB.query("SELECT count(*)::int n FROM media_files")).rows[0].n, 0, "no fixture files left");
});

test("catalog visibility: barcode-only publication is explicit; unknown stock blocks purchases; packaging stays exact", async () => {
  const s = catalogSession!;
  const imageUrl = "/product-images/batch-1/05-distance-gauges-20-22-24mm-gentle-pro.png";
  const create = await call("/api/admin/products", { method: "POST", ...s, body: {
    nameAr: "منتج باركود معزول", nameEn: "Isolated barcode visibility", categoryId,
    barcode: "000GALLERY-UNIQUE", sku: null, imageUrl, salesUnit: "حبة", packLabel: "Box of 12", packQuantity: 12,
  } });
  assert.equal(create.status, 201, create.text);
  const id = create.json.id;
  assert.equal(create.json.status, "draft");
  assert.equal(create.json.sku, null);
  assert.equal(create.json.readyToPublish, true);
  assert.equal(create.json.readyToPurchase, false);
  assert.ok(create.json.purchaseMissingFields.includes("stockQty"));
  assert.equal((await call(`/api/products/${id}`)).status, 404);
  const duplicate = await call("/api/admin/products", { method: "POST", ...s, body: {
    nameAr: "مكرر معزول", nameEn: "Isolated duplicate", barcode: "000GALLERY-UNIQUE",
  } });
  assert.equal(duplicate.status, 409);
  const published = await call(`/api/admin/products/${id}/publish`, { method: "POST", ...s });
  assert.equal(published.status, 200, published.text);
  const detail = (await call(`/api/products/${id}`)).json;
  assert.equal(detail.sku, null);
  assert.equal(detail.inStock, null);
  assert.equal(detail.stockQty, null);
  assert.equal(detail.purchasable, false);
  assert.equal(detail.packLabel, "Box of 12");
  assert.equal(detail.packQuantity, 12);
  assert.equal(detail.salesUnit, "حبة");
  assert.equal("barcode" in detail, false, "internal barcode is not leaked");
  const add = () => call("/api/cart/items", { method: "POST", body: { sessionId: "sess-gallery-isolated", productId: id, quantity: 1 } });
  assert.ok((await add()).status >= 400);
  for (const body of [{ stockQty: 3, inStock: null }, { stockQty: null, inStock: true }]) {
    assert.equal((await call(`/api/admin/products/${id}`, { method: "PATCH", ...s, body })).status, 200);
    assert.ok((await add()).status >= 400, "neither half-known stock combination permits buying");
  }
  const ready = await call(`/api/admin/products/${id}`, { method: "PATCH", ...s, body: {
    price: 25, currency: "SAR", vatRate: 0, priceTaxInclusion: "exclusive", stockQty: 3, inStock: true,
  } });
  assert.equal(ready.status, 200, ready.text);
  assert.equal(ready.json.readyToPurchase, true);
  assert.ok([200, 201].includes((await add()).status), "confirmed inventory can use a barcode without an SKU");
  assert.equal((await DB.query("SELECT sku, barcode, pack_label, pack_quantity FROM products WHERE id=$1", [id])).rows[0].barcode, "000GALLERY-UNIQUE");
  const v = (await DB.query(`INSERT INTO product_variants(product_id,pack_label,barcode,active)
    VALUES($1,'Set of 5','000GALLERY-PACK',true) RETURNING id`, [productId])).rows[0].id;
  const cross = await call("/api/admin/products", { method: "POST", ...s, body: {
    nameAr: "تكرار عبوة معزول", nameEn: "Isolated pack collision", barcode: "000GALLERY-PACK",
  } });
  assert.equal(cross.status, 409, "product identifier cannot reuse a pack barcode");
  await DB.query("DELETE FROM product_variants WHERE id=$1", [v]);
  await call(`/api/admin/products/${id}/unpublish`, { method: "POST", ...s });
  await call(`/api/admin/products/${id}`, { method: "DELETE", ...s });
});

test("ERP stays dry-run with no live writes", async () => {
  const s = catalogSession ?? await login(A1, "10.0.0.12");
  const r = await call("/api/admin/erp/jobs", { cookie: s.cookie });
  assert.equal(r.status, 200); assert.equal(r.json.status.connected, false); assert.equal(r.json.status.mode, "dry-run");
  await DB.end();
});
