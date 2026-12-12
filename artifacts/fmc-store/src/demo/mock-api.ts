/**
 * Clickable-demo backend (VITE_DEMO=1 builds only). Answers the storefront's /api calls in the browser from a
 * snapshot of LOCAL SAMPLE data, so the store can be tried as a static page with no server or database.
 * Cart and orders live in this browser only. Nothing is sent anywhere; admin sign-in is disabled.
 */
import data from "./data.json";

type Json = Record<string, any>;
type Line = { id: number; productId: number; variantId: number | null; quantity: number };
type State = { nextId: number; carts: Record<string, Line[]>; orders: Json[] };

const KEY = "fmc_demo_state_v1";
const load = (): State => {
  try { const s = JSON.parse(localStorage.getItem(KEY) || ""); if (s && s.carts) return s; } catch { /* storage unavailable */ }
  return { nextId: 1, carts: {}, orders: [] };
};
let state = load();
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* keep in memory */ } };

const products = data.products as Json[];
const details = data.details as Record<string, Json>;
const byId = (id: number) => details[String(id)] ?? products.find((p) => p.id === id);

const ok = (body: unknown, status = 200) =>
  new Response(status === 204 ? null : JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
const fail = (status: number, error: string) => ok({ error }, status);
const round = (n: number) => Math.round(n * 100) / 100;

function unitOf(p: Json, variantId: number | null) {
  const v = variantId != null ? (p.variants ?? []).find((x: Json) => x.id === variantId) : null;
  return {
    price: Number(v?.price ?? p.price ?? 0),
    vatRate: Number(v?.vatRate ?? p.vatRate ?? 15),
    inclusion: (v?.priceTaxInclusion ?? p.priceTaxInclusion ?? "exclusive") as string,
    packLabel: v?.packLabel ?? null,
    packQuantity: v?.packQuantity ?? null,
    sku: v?.barcode ?? p.sku ?? null,
  };
}

function cartOf(sessionId: string) {
  const lines = state.carts[sessionId] ?? [];
  const items = lines.map((l) => {
    const p = byId(l.productId)!; const u = unitOf(p, l.variantId);
    return { id: l.id, productId: l.productId, variantId: l.variantId, packLabel: u.packLabel, productName: p.name, productSku: u.sku,
      productImageUrl: p.imageUrl ?? null, price: u.price, quantity: l.quantity, subtotal: round(u.price * l.quantity) };
  });
  return { sessionId, items, total: round(items.reduce((s, i) => s + i.subtotal, 0)), itemCount: items.reduce((s, i) => s + i.quantity, 0) };
}

function quoteOf(sessionId: string, couponCodes: string[] = []) {
  const lines = (state.carts[sessionId] ?? []).map((l) => {
    const p = byId(l.productId)!; const u = unitOf(p, l.variantId);
    const subtotal = round(u.price * l.quantity);
    const vatAmount = u.inclusion === "inclusive" ? round(subtotal - subtotal / (1 + u.vatRate / 100)) : round(subtotal * u.vatRate / 100);
    const lineTotal = u.inclusion === "inclusive" ? subtotal : round(subtotal + vatAmount);
    return { productId: l.productId, variantId: l.variantId, productName: p.name, productSku: u.sku, quantity: l.quantity, price: u.price, subtotal,
      barcode: null, packLabel: u.packLabel, packQuantity: u.packQuantity, currency: "SAR", vatRate: u.vatRate, salesUnit: p.salesUnit ?? null,
      priceTaxInclusion: u.inclusion, cartItemId: l.id, displayName: p.name, discount: 0, vatAmount, lineTotal, taxSetupRequired: false };
  });
  const subtotal = round(lines.reduce((s, l) => s + l.subtotal, 0));
  const vatTotal = round(lines.reduce((s, l) => s + l.vatAmount, 0));
  const exclusiveVat = round(lines.filter((l) => l.priceTaxInclusion !== "inclusive").reduce((s, l) => s + l.vatAmount, 0));
  return { lines, subtotal, discountTotal: 0, taxableBase: round(subtotal - (vatTotal - exclusiveVat)), vatTotal, exclusiveVat,
    includedVat: round(vatTotal - exclusiveVat), shipping: null, total: round(subtotal + exclusiveVat), appliedCoupons: [],
    couponError: couponCodes.length ? "Coupons are not available in this demo." : null, taxSetupRequired: false, canSubmit: lines.length > 0 };
}

function listProducts(q: URLSearchParams) {
  let list = products.slice();
  const cat = Number(q.get("categoryId")); if (cat) list = list.filter((p) => p.categoryId === cat);
  const s = (q.get("search") ?? "").trim().toLowerCase();
  if (s) list = list.filter((p) => [p.name, p.nameAr, p.nameEn, p.sku, p.partNumber].some((f) => String(f ?? "").toLowerCase().includes(s)));
  if (q.get("featured") === "true") list = list.filter((p) => p.featured);
  const brand = q.get("brand"); if (brand) list = list.filter((p) => p.productManufacturer === brand);
  if (q.get("deviceModelId")) list = list.filter((p) => (p.compatibleDevices ?? []).some((d: Json) => String(d.modelId) === q.get("deviceModelId")));
  const offset = Number(q.get("offset") || 0); const limit = Number(q.get("limit") || 50);
  return list.slice(offset, offset + limit);
}

const body = async (init?: RequestInit) => { try { return JSON.parse(String(init?.body ?? "{}")); } catch { return {}; } };

async function handle(url: URL, method: string, init?: RequestInit): Promise<Response> {
  const path = url.pathname.slice(url.pathname.indexOf("/api/") + 4);
  const q = url.searchParams;
  let m: RegExpMatchArray | null;

  if (method === "GET") {
    if (path === "/products") return ok(listProducts(q));
    if ((m = path.match(/^\/products\/(\d+)$/))) { const p = byId(Number(m[1])); return p ? ok(p) : fail(404, "Product not found"); }
    if (path === "/categories") return ok(data.categories);
    if (path === "/catalog-filters") return ok(data.filters);
    if (path === "/offers") return ok(data.offers);
    if (path === "/warranty") return ok(data.warranty);
    if (path === "/maintenance-config") return ok(data.maintenanceConfig);
    if (path === "/referral/program") return ok(data.referral);
    if (path === "/payment/status") return ok({ enabled: false, reason: "Online payment is not available in this demo." });
    if (path === "/cart") return ok(cartOf(q.get("sessionId") ?? ""));
    if ((m = path.match(/^\/orders\/(\d+)$/))) { const o = state.orders.find((x) => x.id === Number(m![1])); return o ? ok(o) : fail(404, "Order not found"); }
    if (path === "/admin-auth/session") return ok({ authenticated: false, setupRequired: false });
    if (path === "/healthz") return ok({ status: "ok" });
  }

  if (path === "/cart/items" && method === "POST") {
    const b = await body(init); const p = byId(Number(b.productId));
    if (!p) return fail(404, "Product not found");
    const lines = (state.carts[b.sessionId] ??= []);
    const variantId = b.variantId ?? null;
    const hit = lines.find((l) => l.productId === p.id && l.variantId === variantId);
    if (hit) hit.quantity += Number(b.quantity || 1); else lines.push({ id: state.nextId++, productId: p.id, variantId, quantity: Number(b.quantity || 1) });
    save(); return ok(cartOf(b.sessionId));
  }
  if ((m = path.match(/^\/cart\/items\/(\d+)$/))) {
    const b = await body(init); const sid = b.sessionId ?? q.get("sessionId") ?? "";
    const lines = state.carts[sid] ?? []; const id = Number(m[1]);
    if (method === "DELETE") state.carts[sid] = lines.filter((l) => l.id !== id);
    else { const l = lines.find((x) => x.id === id); if (l) l.quantity = Math.max(1, Number(b.quantity || 1)); }
    save(); return ok(cartOf(sid));
  }
  if (path === "/checkout/quote" && method === "POST") { const b = await body(init); return ok(quoteOf(b.sessionId ?? "", b.couponCodes ?? [])); }
  if (path === "/orders" && method === "POST") {
    const b = await body(init); const qt = quoteOf(b.sessionId ?? "");
    if (!qt.lines.length) return fail(400, "Cart is empty");
    const id = state.orders.length + 1; const now = new Date();
    const stamp = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, "0")}${String(now.getDate()).padStart(2, "0")}`;
    const order = {
      id, orderNumber: `DEMO-${stamp}-${String(100000 + Math.floor(Math.random() * 899999))}`, status: "pending", paymentStatus: "unpaid",
      total: qt.total, customerName: b.customerName, customerEmail: b.customerEmail, customerPhone: b.customerPhone, shippingAddress: b.shippingAddress,
      notes: b.notes ?? "", moyasarPaymentId: null, sessionId: b.sessionId, subtotal: qt.subtotal, discountTotal: 0, discountSnapshot: [],
      invoiceRequestedAt: null, vatTotal: qt.vatTotal, taxableBase: qt.taxableBase, shippingTotal: null, walletApplied: null, createdAt: now.toISOString(),
      items: qt.lines.map((l, i) => ({ id: i + 1, orderId: id, productId: l.productId, productName: l.productName, productSku: l.productSku, price: l.price,
        quantity: l.quantity, subtotal: l.subtotal, variantId: l.variantId, packLabel: l.packLabel, packQuantity: l.packQuantity, currency: "SAR",
        vatRate: l.vatRate, salesUnit: l.salesUnit, priceTaxInclusion: l.priceTaxInclusion, vatAmount: l.vatAmount, discountAmount: 0, lineTotal: l.lineTotal })),
    };
    state.orders.push(order); state.carts[b.sessionId] = []; save();
    return ok(order, 201);
  }
  if ((m = path.match(/^\/orders\/(\d+)\/invoice-request$/)) && method === "POST") {
    const o = state.orders.find((x) => x.id === Number(m![1])); if (!o) return fail(404, "Order not found");
    o.invoiceRequestedAt = new Date().toISOString(); save(); return ok(o);
  }
  if (path === "/maintenance-requests" && method === "POST") { const b = await body(init); return ok({ id: state.nextId++, ...b, status: "new", createdAt: new Date().toISOString() }, 201); }
  if (path === "/quotes" && method === "POST") { const b = await body(init); return ok({ id: state.nextId++, ...b, status: "new", createdAt: new Date().toISOString() }, 201); }
  if (path === "/analytics/events") return ok(null, 204);
  if (path === "/admin-auth/login") return fail(403, "Admin sign-in is turned off in this demo.");
  return fail(404, "Not available in this demo");
}

export function installDemoApi() {
  const real = window.fetch.bind(window);
  window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    const raw = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    const url = new URL(raw, location.href);
    if (!url.pathname.includes("/api/")) return real(input, init);
    const method = (init?.method ?? (input instanceof Request ? input.method : "GET")).toUpperCase();
    await new Promise((r) => setTimeout(r, 120)); // feel of a real network round trip
    return handle(url, method, init);
  };
}
