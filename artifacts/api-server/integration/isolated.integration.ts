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

test("ERP stays dry-run with no live writes", async () => {
  const s = await login(A1, "10.0.0.12");
  const r = await call("/api/admin/erp/jobs", { cookie: s.cookie });
  assert.equal(r.status, 200); assert.equal(r.json.status.connected, false); assert.equal(r.json.status.mode, "dry-run");
  await DB.end();
});
