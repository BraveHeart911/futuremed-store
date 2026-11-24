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

test("variants: draft pack product cannot publish until a pack is saleable; parent price/barcode stay NULL", async () => {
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
  assert.ok(admin.missingFields.includes("variantSaleable"));
  assert.equal((await call(`/api/products/${gaugeId}`)).status, 404);
  const blocked = await call(`/api/admin/products/${gaugeId}/publish`, { method: "POST", cookie: s.cookie, csrf: s.csrf });
  assert.equal(blocked.status, 422); assert.ok(blocked.json.missingFields.includes("variantSaleable"));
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

test("tax: 15% item with unspecified treatment is blocked from publishing and checkout; exclusive VAT is added", async () => {
  const s = await login(A1, "10.0.1.2");
  taxedId = (await DB.query(`INSERT INTO products(name,name_en,name_ar,sku,price,currency,vat_rate,category_id,in_stock,stock_qty,status,image_url)
    VALUES('IT Taxed','IT Taxed','خاضع','IT-TX',900,'SAR',15,$1,true,10,'draft',$2) RETURNING id`, [categoryId, IMG])).rows[0].id;
  const blocked = await call(`/api/admin/products/${taxedId}/publish`, { method: "POST", cookie: s.cookie, csrf: s.csrf });
  assert.equal(blocked.status, 422); assert.deepEqual(blocked.json.missingFields, ["taxInclusion"]);
  // Simulate a legacy published row to prove checkout also refuses it.
  await DB.query("UPDATE products SET status = 'published' WHERE id = $1", [taxedId]);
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

test("ERP stays dry-run with no live writes", async () => {
  const s = await login(A1, "10.0.0.12");
  const r = await call("/api/admin/erp/jobs", { cookie: s.cookie });
  assert.equal(r.status, 200); assert.equal(r.json.status.connected, false); assert.equal(r.json.status.mode, "dry-run");
  await DB.end();
});
