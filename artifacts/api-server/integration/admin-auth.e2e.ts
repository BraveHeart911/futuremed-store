/**
 * Super Admin bootstrap + authentication end-to-end suite.
 *
 * MODE=isolated  (default): runs against a throwaway PostgreSQL cluster with synthetic, per-run credentials.
 *                The suite starts/stops its own API processes to test bootstrap from missing, partial,
 *                complete and conflicting secrets.
 * MODE=permanent: runs against the Development API and database using the owner's four ADMIN_* secrets.
 *                It never restarts servers, never creates records except its own sessions/audit rows,
 *                and sends only invalid payloads to mutating admin endpoints.
 *
 * Credentials are read from the environment only and are never printed or included in assertion messages.
 */
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { spawn, type ChildProcess } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync, readdirSync, existsSync, statSync } from "node:fs";
import http from "node:http";
import path from "node:path";
import pg from "pg";
import { chromium, type Browser } from "playwright-core";

const MODE = process.env.MODE === "permanent" ? "permanent" : "isolated";
const ROOT = path.resolve(import.meta.dirname, "../../..");
const API_SRC = path.join(ROOT, "artifacts/api-server/src");
const DB = new pg.Pool({ connectionString: process.env.E2E_DATABASE_URL! });
const sha = (v: string) => createHash("sha256").update(v).digest("hex");

type Creds = { email: string; password: string };
const ACCOUNTS: [Creds, Creds] = MODE === "permanent"
  ? [{ email: process.env.ADMIN_PRIMARY_EMAIL!, password: process.env.ADMIN_PRIMARY_PASSWORD! },
     { email: process.env.ADMIN_SECONDARY_EMAIL!, password: process.env.ADMIN_SECONDARY_PASSWORD! }]
  : [{ email: process.env.SYN_EMAIL_1!, password: process.env.SYN_PASSWORD_1! },
     { email: process.env.SYN_EMAIL_2!, password: process.env.SYN_PASSWORD_2! }];
const SECRETS = (a = ACCOUNTS) => ({ ADMIN_PRIMARY_EMAIL: a[0].email, ADMIN_PRIMARY_PASSWORD: a[0].password,
  ADMIN_SECONDARY_EMAIL: a[1].email, ADMIN_SECONDARY_PASSWORD: a[1].password });
const ALL_SECRET_VALUES = ACCOUNTS.flatMap(a => [a.password]);

// ---------- API process control (isolated mode only) ----------
const API_PORT = 18950;
let API = MODE === "permanent" ? process.env.E2E_API_BASE! : `http://localhost:${API_PORT}`;
let server: ChildProcess | null = null;
async function startApi(secrets: Record<string, string | undefined>) {
  await stopApi();
  const env: Record<string, string> = { PATH: process.env.PATH!, HOME: process.env.HOME ?? "/tmp",
    NODE_ENV: "development", PORT: String(API_PORT), DATABASE_URL: process.env.E2E_DATABASE_URL! };
  for (const [k, v] of Object.entries(secrets)) if (v !== undefined) env[k] = v;
  server = spawn("node", [path.join(ROOT, "artifacts/api-server/dist/index.mjs")], { env, stdio: "ignore" });
  for (let i = 0; i < 80; i++) {
    try { if ((await fetch(`${API}/api/healthz`)).ok) return; } catch { /* starting */ }
    await new Promise(r => setTimeout(r, 250));
  }
  throw new Error("API did not start");
}
async function stopApi() {
  if (!server) return;
  const s = server; server = null;
  await new Promise<void>(r => { s.once("exit", () => r()); s.kill("SIGTERM"); setTimeout(() => { s.kill("SIGKILL"); r(); }, 3000); });
}

// ---------- HTTP helpers ----------
let ipSeq = 1;
const freshIp = () => `10.77.${Math.floor(ipSeq / 250)}.${(ipSeq++ % 250) + 1}`;
async function call(p: string, o: { method?: string; body?: unknown; cookie?: string; csrf?: string; origin?: string | null; ip?: string; base?: string } = {}) {
  const base = o.base ?? API;
  const headers: Record<string, string> = { Accept: "application/json", "X-Forwarded-For": o.ip ?? "10.70.0.1" };
  if (o.body !== undefined) headers["Content-Type"] = "application/json";
  if (o.cookie) headers.Cookie = o.cookie;
  if (o.csrf) headers["x-csrf-token"] = o.csrf;
  if (o.origin !== null) headers.Origin = o.origin ?? base;
  const res = await fetch(base + p, { method: o.method ?? "GET", headers, body: o.body === undefined ? undefined : JSON.stringify(o.body), redirect: "manual" });
  const text = await res.text();
  let json: any = null; try { json = JSON.parse(text); } catch { /* not json */ }
  return { status: res.status, json, text, setCookie: res.headers.get("set-cookie") ?? "" };
}
async function login(a: Creds, extra: { cookie?: string } = {}) {
  const r = await call("/api/admin-auth/login", { method: "POST", body: a, ip: freshIp(), cookie: extra.cookie });
  assert.equal(r.status, 200, `login status ${r.status}`);
  return { cookie: r.setCookie.split(";")[0], csrf: r.json.csrfToken as string, raw: r.setCookie };
}
const tokenOf = (cookie: string) => cookie.split("=")[1];
const adminCount = async () => (await DB.query("SELECT count(*)::int n FROM super_admins")).rows[0].n as number;

// ---------- Route inventory parsed from source, so new admin routes are covered automatically ----------
function adminRoutes() {
  const out: { method: string; path: string }[] = [];
  for (const f of readdirSync(path.join(API_SRC, "routes")).filter(f => f.endsWith(".ts"))) {
    const src = readFileSync(path.join(API_SRC, "routes", f), "utf8");
    for (const m of src.matchAll(/router\.(get|post|put|patch|delete)\(\s*"(\/(?:admin|dashboard)[^"]*)"/g))
      out.push({ method: m[1].toUpperCase(), path: "/api" + m[2].replace(/:[A-Za-z]+/g, "999999") });
  }
  return out;
}
const ROUTES = adminRoutes();

// ---------- Phase A: bootstrap behaviour (isolated only) ----------
if (MODE === "isolated") {
  test("bootstrap: no secrets → zero accounts, admin closed, every admin API 401", async () => {
    await startApi({});
    const s = await call("/api/admin-auth/session");
    assert.equal(s.json.setupRequired, true); assert.equal(s.json.authenticated, false);
    assert.equal((await call("/api/admin-auth/login", { method: "POST", body: ACCOUNTS[0], ip: freshIp() })).status, 503);
    for (const r of ROUTES) assert.equal((await call(r.path, { method: r.method, body: r.method === "GET" ? undefined : {} })).status, 401, `${r.method} ${r.path}`);
    assert.equal(await adminCount(), 0);
  });

  test("bootstrap: partial or weak secrets never create accounts", async () => {
    const full = SECRETS();
    const variants: Record<string, string | undefined>[] = [
      { ...full, ADMIN_SECONDARY_PASSWORD: undefined },
      { ...full, ADMIN_PRIMARY_EMAIL: undefined },
      { ...full, ADMIN_SECONDARY_PASSWORD: full.ADMIN_PRIMARY_PASSWORD },          // identical passwords
      { ...full, ADMIN_SECONDARY_EMAIL: full.ADMIN_PRIMARY_EMAIL },                // identical emails
      { ...full, ADMIN_PRIMARY_PASSWORD: "short-pass" },                           // under 14 chars
      { ...full, ADMIN_PRIMARY_EMAIL: "not-an-email" },
    ];
    for (const v of variants) {
      await startApi(v);
      assert.equal((await call("/api/admin-auth/session")).json.setupRequired, true);
      assert.equal(await adminCount(), 0);
    }
  });

  test("bootstrap: four valid secrets create exactly two argon2id accounts, race-safe", async () => {
    await startApi(SECRETS());
    const results = await Promise.all(Array.from({ length: 12 }, () => call("/api/admin-auth/session")));
    assert.ok(results.every(r => r.json.setupRequired === false));
    const { rows } = await DB.query("SELECT slot, email, password_hash, active FROM super_admins ORDER BY slot");
    assert.deepEqual(rows.map(r => r.slot), [1, 2]);
    assert.equal(rows[0].email, ACCOUNTS[0].email.toLowerCase()); assert.equal(rows[1].email, ACCOUNTS[1].email.toLowerCase());
    for (const r of rows) {
      assert.match(r.password_hash, /^\$argon2id\$v=19\$m=65536,t=3,p=1\$/);
      assert.ok(!ALL_SECRET_VALUES.some(p => r.password_hash.includes(p)));
    }
    assert.equal((await DB.query("SELECT count(*)::int n FROM security_audit WHERE action='bootstrap'")).rows[0].n, 1);
  });

  test("bootstrap: idempotent across restarts (no new rows, hashes unchanged)", async () => {
    const before = (await DB.query("SELECT slot, password_hash FROM super_admins ORDER BY slot")).rows;
    await startApi(SECRETS());
    assert.equal((await call("/api/admin-auth/session")).json.setupRequired, false);
    const afterRows = (await DB.query("SELECT slot, password_hash FROM super_admins ORDER BY slot")).rows;
    assert.deepEqual(afterRows, before);
  });
}

// ---------- Phase B: authentication for BOTH accounts ----------
test("permanent mode precondition: exactly two accounts provisioned from secrets", { skip: MODE !== "permanent" }, async () => {
  assert.equal((await call("/api/admin-auth/session")).json.setupRequired, false);
  const { rows } = await DB.query("SELECT slot, email, password_hash FROM super_admins ORDER BY slot");
  assert.deepEqual(rows.map(r => r.slot), [1, 2]);
  assert.equal(rows[0].email, ACCOUNTS[0].email.trim().toLowerCase());
  assert.equal(rows[1].email, ACCOUNTS[1].email.trim().toLowerCase());
  for (const r of rows) assert.match(r.password_hash, /^\$argon2id\$/);
});

ACCOUNTS.forEach((acct, i) => {
  const label = i === 0 ? "primary" : "secondary";
  test(`${label}: login sets a hardened session cookie and returns a CSRF token`, async () => {
    const s = await login(acct);
    assert.match(s.raw, /^__Host-fmc_admin=[a-f0-9]{64};/);
    for (const attr of [/HttpOnly/i, /Secure/i, /SameSite=Strict/i, /Path=\//i]) assert.match(s.raw, attr);
    assert.doesNotMatch(s.raw, /Domain=/i);
    const sess = await call("/api/admin-auth/session", { cookie: s.cookie });
    assert.equal(sess.json.authenticated, true); assert.equal(sess.json.csrfToken, s.csrf);
    const row = (await DB.query("SELECT admin_slot FROM admin_sessions WHERE token_hash=$1", [sha(tokenOf(s.cookie))])).rows[0];
    assert.equal(row.admin_slot, i + 1);
    assert.equal((await DB.query("SELECT count(*)::int n FROM admin_sessions WHERE token_hash=$1", [tokenOf(s.cookie)])).rows[0].n, 0, "raw token never stored");
  });

  test(`${label}: every admin API — anonymous 401, authorised read, CSRF and Origin enforced`, async () => {
    const s = await login(acct);
    for (const r of ROUTES) {
      const name = `${r.method} ${r.path}`;
      const write = r.method !== "GET";
      assert.equal((await call(r.path, { method: r.method, body: write ? {} : undefined })).status, 401, `anon ${name}`);
      if (!write) {
        const ok = await call(r.path, { cookie: s.cookie });
        assert.ok(ok.status !== 401 && ok.status !== 403 && ok.status < 500, `${name} → ${ok.status}`);
        continue;
      }
      // Mutations only ever carry an empty/invalid payload against non-existent ids → no real writes.
      assert.equal((await call(r.path, { method: r.method, body: {}, cookie: s.cookie })).status, 403, `no csrf ${name}`);
      assert.equal((await call(r.path, { method: r.method, body: {}, cookie: s.cookie, csrf: "0".repeat(64) })).status, 403, `wrong csrf ${name}`);
      assert.equal((await call(r.path, { method: r.method, body: {}, cookie: s.cookie, csrf: s.csrf, origin: "https://evil.example" })).status, 403, `cross-origin ${name}`);
      assert.equal((await call(r.path, { method: r.method, body: {}, cookie: s.cookie, csrf: s.csrf, origin: null })).status, 403, `no origin ${name}`);
      const passed = await call(r.path, { method: r.method, body: {}, cookie: s.cookie, csrf: s.csrf });
      assert.ok(passed.status !== 401 && passed.status !== 403 && passed.status < 500 && passed.status !== 200 && passed.status !== 201,
        `${name} with valid CSRF should reach validation (4xx), got ${passed.status}`);
    }
  });

  test(`${label}: wrong password and unknown user get the same generic error; Origin required on login`, async () => {
    const wrong = await call("/api/admin-auth/login", { method: "POST", body: { email: acct.email, password: "definitely-not-it-0000" }, ip: freshIp() });
    const unknown = await call("/api/admin-auth/login", { method: "POST", body: { email: "nobody@example.invalid", password: "definitely-not-it-0000" }, ip: freshIp() });
    assert.equal(wrong.status, 401); assert.equal(unknown.status, 401); assert.equal(wrong.text, unknown.text);
    assert.equal((await call("/api/admin-auth/login", { method: "POST", body: acct, origin: "https://evil.example", ip: freshIp() })).status, 403);
    assert.equal((await call("/api/admin-auth/login", { method: "POST", body: acct, origin: null, ip: freshIp() })).status, 403);
  });

  test(`${label}: re-login rotates the session and revokes the previous token`, async () => {
    const a = await login(acct);
    const b = await login(acct, { cookie: a.cookie });
    assert.notEqual(b.cookie, a.cookie);
    assert.equal((await call("/api/admin/audit", { cookie: a.cookie })).status, 401);
    assert.equal((await call("/api/admin/audit", { cookie: b.cookie })).status, 200);
  });

  test(`${label}: logout revokes the session server-side (requires CSRF)`, async () => {
    const s = await login(acct);
    assert.equal((await call("/api/admin-auth/logout", { method: "POST", cookie: s.cookie })).status, 403);
    assert.equal((await call("/api/admin-auth/logout", { method: "POST", cookie: s.cookie, csrf: s.csrf })).status, 204);
    assert.equal((await call("/api/admin/audit", { cookie: s.cookie })).status, 401);
    assert.equal((await DB.query("SELECT count(*)::int n FROM admin_sessions WHERE token_hash=$1", [sha(tokenOf(s.cookie))])).rows[0].n, 0);
  });

  test(`${label}: idle expiry (30 min) and absolute expiry (8 h) are enforced`, async () => {
    const idle = await login(acct);
    await DB.query("UPDATE admin_sessions SET last_seen_at = now() - interval '31 minutes' WHERE token_hash=$1", [sha(tokenOf(idle.cookie))]);
    assert.equal((await call("/api/admin/audit", { cookie: idle.cookie })).status, 401);
    const abs = await login(acct);
    await DB.query("UPDATE admin_sessions SET expires_at = now() - interval '1 second' WHERE token_hash=$1", [sha(tokenOf(abs.cookie))]);
    assert.equal((await call("/api/admin/audit", { cookie: abs.cookie })).status, 401);
    const recent = await login(acct);
    await DB.query("UPDATE admin_sessions SET last_seen_at = now() - interval '29 minutes' WHERE token_hash=$1", [sha(tokenOf(recent.cookie))]);
    assert.equal((await call("/api/admin/audit", { cookie: recent.cookie })).status, 200, "activity inside the idle window keeps the session");
  });
});

test("forged or malformed session cookies are rejected", async () => {
  for (const c of ["__Host-fmc_admin=" + "a".repeat(64), "__Host-fmc_admin=../../etc", "__Host-fmc_admin="])
    assert.equal((await call("/api/admin/audit", { cookie: c })).status, 401);
});

// ---------- Phase C: no third admin ----------
test("no third admin: database constraint rejects any extra slot", async () => {
  const before = await adminCount();
  await assert.rejects(DB.query("INSERT INTO super_admins(slot,email,password_hash) VALUES(3,'third@example.invalid','x')"));
  await assert.rejects(DB.query("INSERT INTO super_admins(slot,email,password_hash) VALUES(0,'third@example.invalid','x')"));
  await assert.rejects(DB.query("INSERT INTO super_admins(slot,email,password_hash) VALUES(1,'third@example.invalid','x')"));
  assert.equal(await adminCount(), before);
  const cols = (await DB.query("SELECT column_name FROM information_schema.columns WHERE table_name='super_admins'")).rows.map(r => r.column_name);
  assert.ok(!cols.some(c => /role|permission|staff/.test(c)), "no role/staff columns");
});

test("no third admin: no API path creates admins, even for an authenticated Super Admin", async () => {
  const s = await login(ACCOUNTS[0]);
  const body = { email: "third@example.invalid", password: "Third-Admin-Attempt-123" };
  for (const p of ["/api/admin-auth/register", "/api/admin-auth/signup", "/api/admin-auth/users", "/api/admin/admins", "/api/admin/users",
    "/api/admin/super-admins", "/api/admin/staff", "/api/admin/employees", "/api/admin/invite", "/api/admin/roles"]) {
    const anon = await call(p, { method: "POST", body, ip: freshIp() });
    assert.ok([401, 404].includes(anon.status), `anon ${p} → ${anon.status}`);
    const auth = await call(p, { method: "POST", body, cookie: s.cookie, csrf: s.csrf });
    assert.equal(auth.status, 404, `auth ${p}`);
  }
  assert.equal(await adminCount(), 2);
  // Source-level guarantee: the only INSERT into super_admins is the two-slot bootstrap.
  const hits: string[] = [];
  const walk = (d: string) => readdirSync(d).forEach(f => { const p = path.join(d, f);
    if (statSync(p).isDirectory()) walk(p); else if (p.endsWith(".ts") && !p.endsWith(".test.ts") && /INSERT INTO super_admins/i.test(readFileSync(p, "utf8"))) hits.push(path.relative(API_SRC, p)); });
  walk(API_SRC);
  assert.deepEqual(hits, ["lib/admin-security.ts"]);
  const front = path.join(ROOT, "artifacts/fmc-store/src");
  const signup: string[] = [];
  const walkF = (d: string) => readdirSync(d).forEach(f => { const p = path.join(d, f);
    if (statSync(p).isDirectory()) walkF(p); else if (/\.tsx?$/.test(p) && /admin-auth\/(register|signup)|\/admin\/(users|admins|staff)\b/.test(readFileSync(p, "utf8"))) signup.push(p); });
  walkF(front);
  assert.deepEqual(signup, [], "no admin signup UI");
});

if (MODE === "isolated") {
  test("no third admin: changing a secret to a new address fails closed and never adds a row", async () => {
    await startApi({ ...SECRETS(), ADMIN_SECONDARY_EMAIL: "third-admin@example.invalid" });
    assert.equal((await call("/api/admin-auth/session")).json.setupRequired, true);
    assert.equal((await call("/api/admin-auth/login", { method: "POST", body: ACCOUNTS[0], ip: freshIp() })).status, 503);
    assert.equal(await adminCount(), 2);
    assert.equal((await DB.query("SELECT count(*)::int n FROM super_admins WHERE email='third-admin@example.invalid'")).rows[0].n, 0);
    await startApi(SECRETS());
    assert.equal((await call("/api/admin-auth/session")).json.setupRequired, false);
  });
}

// ---------- Phase D: protected admin pages in a real browser ----------
const WEB_DIR = process.env.E2E_WEB_DIR;
let WEB = MODE === "permanent" ? process.env.E2E_WEB_BASE! : "";
let web: http.Server | null = null;
let browser: Browser | null = null;
function adminPages() {
  const src = readFileSync(path.join(ROOT, "artifacts/fmc-store/src/App.tsx"), "utf8");
  return [...src.matchAll(/\["(\/admin[^"]*)"/g)].map(m => m[1]);
}
async function startWeb() {
  if (MODE === "permanent") return;
  assert.ok(WEB_DIR && existsSync(path.join(WEB_DIR, "index.html")), "frontend build missing");
  web = http.createServer((req, res) => {
    if (req.url!.startsWith("/api/")) {
      const up = http.request({ host: "localhost", port: API_PORT, path: req.url, method: req.method, headers: req.headers }, r => { res.writeHead(r.statusCode!, r.headers); r.pipe(res); });
      req.pipe(up); up.on("error", () => { res.writeHead(502); res.end(); }); return;
    }
    const clean = decodeURIComponent(req.url!.split("?")[0]);
    let file = path.join(WEB_DIR!, path.normalize(clean));
    if (!file.startsWith(WEB_DIR!) || !existsSync(file) || statSync(file).isDirectory()) file = path.join(WEB_DIR!, "index.html");
    const type = { ".js": "text/javascript", ".css": "text/css", ".html": "text/html", ".svg": "image/svg+xml", ".png": "image/png", ".webp": "image/webp" }[path.extname(file)] ?? "application/octet-stream";
    res.writeHead(200, { "Content-Type": type }); res.end(readFileSync(file));
  });
  await new Promise<void>(r => web!.listen(0, "127.0.0.1", () => r()));
  WEB = `http://localhost:${(web.address() as any).port}`;
}

test("admin pages: anonymous visitors see only the sign-in screen and receive no admin data", async () => {
  await startWeb();
  browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH ?? "/repl/tools/bin/chromium", args: ["--no-sandbox"] });
  const page = await (await browser.newContext()).newPage();
  const leaked: string[] = [];
  page.on("response", r => { if (/\/api\/(admin|dashboard)\//.test(r.url()) && r.status() < 400) leaked.push(`${r.status()} ${r.url()}`); });
  for (const p of adminPages()) {
    await page.goto(WEB + p);
    await page.getByTestId("input-admin-email").waitFor({ timeout: 15000 });
    assert.equal(await page.getByTestId("button-admin-logout").count(), 0, p);
  }
  assert.deepEqual(leaked, []);
});

ACCOUNTS.forEach((acct, i) => {
  test(`${i === 0 ? "primary" : "secondary"}: browser sign-in opens every protected admin page, logout closes them`, async () => {
    const ctx = await browser!.newContext();
    const page = await ctx.newPage();
    const errors: string[] = [];
    page.on("response", r => { if (/\/api\/(admin|dashboard)\//.test(r.url()) && (r.status() === 401 || r.status() === 403 || r.status() >= 500)) errors.push(`${r.status()} ${new URL(r.url()).pathname}`); });
    await page.goto(WEB + "/admin");
    await page.getByTestId("input-admin-email").fill(acct.email);
    await page.getByTestId("input-admin-password").fill(acct.password);
    await page.getByTestId("button-admin-login").click();
    await page.getByTestId("button-admin-logout").waitFor({ timeout: 15000 });
    const cookies = await ctx.cookies();
    const c = cookies.find(x => x.name === "__Host-fmc_admin");
    assert.ok(c && c.httpOnly && c.secure && c.sameSite === "Strict");
    assert.equal(await page.evaluate(() => document.cookie.includes("fmc_admin")), false, "cookie not readable by scripts");
    for (const p of adminPages()) {
      await page.goto(WEB + p);
      await page.getByTestId("button-admin-logout").waitFor({ timeout: 15000 });
      assert.equal(await page.getByTestId("input-admin-email").count(), 0, p);
      await page.waitForLoadState("networkidle");
    }
    assert.deepEqual(errors, []);
    await page.getByTestId("button-admin-logout").click();
    await page.getByTestId("input-admin-email").waitFor({ timeout: 15000 });
    await page.goto(WEB + "/admin/orders");
    await page.getByTestId("input-admin-email").waitFor({ timeout: 15000 });
    await ctx.close();
  });
});

// ---------- Phase E: customer side unchanged ----------
test("customer login stays disabled; guest browsing works", async () => {
  const st = await call("/api/customer/status");
  assert.equal(st.json.authAvailable, false); assert.equal(st.json.guestCheckout, true);
  assert.equal((await call("/api/referral/program")).json.enabled, false);
  assert.equal((await call("/api/products")).status, 200);
  assert.equal((await call("/api/categories")).status, 200);
});

test("guest checkout works without any account", { skip: MODE === "permanent" ? "would create an order in the real Development DB" : false }, async () => {
  const cat = (await DB.query("INSERT INTO categories(name,slug) VALUES('E2E','e2e-cat') RETURNING id")).rows[0].id;
  const pid = (await DB.query(`INSERT INTO products(name,name_en,sku,price,currency,category_id,in_stock,stock_qty,status,vat_rate,price_tax_inclusion)
    VALUES('E2E Item','E2E Item','E2E-1',100,'SAR',$1,true,5,'published',0,'exclusive') RETURNING id`, [cat])).rows[0].id;
  const sid = "guest-e2e-session-0001";
  assert.ok((await call("/api/cart/items", { method: "POST", body: { sessionId: sid, productId: pid, quantity: 1 } })).status < 300);
  const o = await call("/api/orders", { method: "POST", body: { sessionId: sid, customerName: "Guest", customerEmail: "guest@example.invalid", customerPhone: "0500000000", shippingAddress: "Riyadh" } });
  assert.equal(o.status, 201, `order ${o.status}`);
});

// ---------- Phase F: rate limiting (last: it exhausts the per-process limiter) ----------
test("login rate limiting: 11th attempt from one client is refused even with the right password", async () => {
  const ip = freshIp();
  const statuses: number[] = [];
  for (let i = 0; i < 10; i++) statuses.push((await call("/api/admin-auth/login", { method: "POST", body: { email: ACCOUNTS[1].email, password: "wrong-password-rl-000" }, ip })).status);
  assert.ok(statuses.every(s => s === 401), statuses.join(","));
  assert.equal((await call("/api/admin-auth/login", { method: "POST", body: ACCOUNTS[1], ip })).status, 429);
});

test("audit trail recorded the run and contains no secrets", async () => {
  const rows = (await DB.query("SELECT * FROM security_audit")).rows;
  assert.ok(rows.some(r => r.action === "login" && r.outcome === "success" && r.admin_slot === 1));
  assert.ok(rows.some(r => r.action === "login" && r.outcome === "success" && r.admin_slot === 2));
  assert.ok(rows.some(r => r.action === "csrf-rejected"));
  assert.ok(rows.some(r => r.action === "logout"));
  const blob = JSON.stringify(rows);
  assert.ok(!ALL_SECRET_VALUES.some(p => blob.includes(p)), "audit holds no passwords");
  await assert.rejects(DB.query("UPDATE security_audit SET outcome='tamper'"));
  await assert.rejects(DB.query("DELETE FROM security_audit"));
});

after(async () => {
  await browser?.close().catch(() => {});
  await new Promise<void>(r => (web ? web.close(() => r()) : r()));
  await stopApi();
  await DB.end();
});
