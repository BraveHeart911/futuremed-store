/**
 * Pure commerce rules (no I/O) so they can be unit tested exhaustively.
 * All money is handled in integer halalas to avoid floating point drift.
 */
export const toHalalas = (sar: number | string | null | undefined) => Math.round(Number(sar ?? 0) * 100);
export const toSar = (halalas: number) => Math.round(halalas) / 100;

// ---------------------------------------------------------------- coupons
export interface CouponRule {
  id: number; code: string; kind: "percent" | "fixed"; value: number;
  productIds: number[] | null; categoryIds: number[] | null; minOrderSar: number | null;
  startsAt: Date | null; endsAt: Date | null; usageLimit: number | null; perCompanyLimit: number | null;
  stackable: boolean; active: boolean;
}
export interface PricedLine { productId: number; categoryId: number | null; subtotal: number }
export interface CouponUsage { total: number; byCompany: number }
export type CouponResult =
  | { ok: true; subtotal: number; discountTotal: number; total: number;
      applied: { couponId: number; code: string; kind: string; value: number; discount: number }[] }
  | { ok: false; reason: string };

export function evaluateCoupons(coupons: CouponRule[], lines: PricedLine[], now: Date,
  usage: Map<number, CouponUsage>, companyId: number | null): CouponResult {
  const subtotalH = lines.reduce((s, l) => s + toHalalas(l.subtotal), 0);
  if (coupons.length === 0) return { ok: true, subtotal: toSar(subtotalH), discountTotal: 0, total: toSar(subtotalH), applied: [] };
  if (new Set(coupons.map(c => c.id)).size !== coupons.length) return { ok: false, reason: "duplicate_coupon" };
  // Explicit stacking rule: more than one coupon is only allowed when every coupon is stackable.
  if (coupons.length > 1 && coupons.some(c => !c.stackable)) return { ok: false, reason: "not_stackable" };
  let remaining = subtotalH;
  const applied = [];
  for (const c of coupons) {
    if (!c.active) return { ok: false, reason: "inactive" };
    if (c.startsAt && now < c.startsAt) return { ok: false, reason: "not_started" };
    if (c.endsAt && now >= c.endsAt) return { ok: false, reason: "expired" };
    const u = usage.get(c.id) ?? { total: 0, byCompany: 0 };
    if (c.usageLimit != null && u.total >= c.usageLimit) return { ok: false, reason: "usage_limit" };
    if (c.perCompanyLimit != null) {
      if (companyId == null) return { ok: false, reason: "account_required" };
      if (u.byCompany >= c.perCompanyLimit) return { ok: false, reason: "company_limit" };
    }
    if (c.minOrderSar != null && subtotalH < toHalalas(c.minOrderSar)) return { ok: false, reason: "minimum_not_met" };
    const targeted = (c.productIds?.length || c.categoryIds?.length)
      ? lines.filter(l => c.productIds?.includes(l.productId) || (l.categoryId != null && c.categoryIds?.includes(l.categoryId)))
      : lines;
    const eligibleH = targeted.reduce((s, l) => s + toHalalas(l.subtotal), 0);
    if (eligibleH === 0) return { ok: false, reason: "no_eligible_items" };
    const raw = c.kind === "percent" ? Math.floor(eligibleH * c.value / 100) : toHalalas(c.value);
    const discount = Math.min(raw, eligibleH, remaining);
    remaining -= discount;
    applied.push({ couponId: c.id, code: c.code, kind: c.kind, value: c.value, discount: toSar(discount) });
  }
  return { ok: true, subtotal: toSar(subtotalH), discountTotal: toSar(subtotalH - remaining), total: toSar(remaining), applied };
}

// ---------------------------------------------------------------- referrals
export interface SpendOrder {
  paymentStatus: string; status: string; settledAt: Date | null;
  subtotal: number | null; discountTotal: number | null; refundedAmount: number | null;
}
const EXCLUDED_STATUSES = new Set(["cancelled", "refunded", "reversed"]);
/** Paid AND settled merchandise after discounts, before VAT/shipping, net of refunds. */
export function qualifyingSpendHalalas(orders: SpendOrder[]): number {
  return orders.reduce((sum, o) => {
    if (o.paymentStatus !== "paid" || !o.settledAt || EXCLUDED_STATUSES.has(o.status) || o.subtotal == null) return sum;
    const net = toHalalas(o.subtotal) - toHalalas(o.discountTotal) - toHalalas(o.refundedAmount);
    return sum + Math.max(0, net);
  }, 0);
}

export type ReferralAction =
  | { kind: "none" }
  | { kind: "credit"; amount: number; idempotencyKey: string }
  | { kind: "reversal"; amount: number; idempotencyKey: string };
/**
 * A referral earns its reward exactly once. If later refunds drop the referred company
 * below the threshold, the credit is reversed once; it is never re-issued automatically.
 */
export function referralAction(referralId: number, spendH: number, thresholdSar: number, rewardSar: number,
  ledger: { kind: string; amount: number }[]): ReferralAction {
  const credited = ledger.find(l => l.kind === "referral_credit");
  const reversed = ledger.some(l => l.kind === "reversal");
  if (!credited && !reversed && spendH >= toHalalas(thresholdSar))
    return { kind: "credit", amount: rewardSar, idempotencyKey: `referral:${referralId}:credit` };
  if (credited && !reversed && spendH < toHalalas(thresholdSar))
    return { kind: "reversal", amount: -Number(credited.amount), idempotencyKey: `referral:${referralId}:reversal` };
  return { kind: "none" };
}

/** Rejects self, circular (any ancestor) and duplicate-identity referrals. */
export function attributionError(referrerId: number, referredId: number,
  referredBy: Map<number, number>, identity: Map<number, string | null>): string | null {
  if (referrerId === referredId) return "self_referral";
  if (referredBy.has(referredId)) return "already_referred";
  const a = identity.get(referrerId), b = identity.get(referredId);
  if (a && b && a === b) return "duplicate_identity";
  for (let cur: number | undefined = referrerId, depth = 0; cur != null && depth < 1000; cur = referredBy.get(cur), depth++)
    if (cur === referredId) return "circular_referral";
  return null;
}

export const walletBalance = (ledger: { amount: number | string }[]) =>
  toSar(ledger.reduce((s, l) => s + toHalalas(l.amount), 0));

// ---------------------------------------------------------------- analytics
export const ANALYTICS_EVENTS = new Set([
  "session_start", "session_end", "page_view", "product_view", "category_view", "search", "filter_use",
  "cart_add", "cart_remove", "checkout_start", "checkout_complete", "referral_click", "coupon_redeem", "login", "logout",
]);
const DEVICES = new Set(["mobile", "tablet", "desktop"]);
const token = (v: unknown, max = 64) =>
  typeof v === "string" && /^[A-Za-z0-9_.\-]{1,64}$/.test(v) ? v.slice(0, max) : null;
const intOrNull = (v: unknown) => (typeof v === "number" && Number.isSafeInteger(v) && v > 0 ? v : null);

/**
 * Builds a storable analytics row from untrusted input. Unknown fields are dropped, so
 * names, emails, phones, addresses, tokens and IPs can never be persisted.
 */
export function sanitizeAnalyticsEvent(input: Record<string, unknown>, authenticated: boolean) {
  const name = typeof input.name === "string" && ANALYTICS_EVENTS.has(input.name) ? input.name : null;
  const visitorId = token(input.visitorId), sessionId = token(input.sessionId);
  if (!name || !visitorId || !sessionId) return null;
  let path: string | null = null;
  if (typeof input.path === "string" && input.path.startsWith("/")) path = input.path.split(/[?#]/)[0].slice(0, 200);
  let referrerHost: string | null = null;
  if (typeof input.referrer === "string") { try { referrerHost = new URL(input.referrer).hostname.slice(0, 120); } catch { /* drop */ } }
  return {
    name, visitorId, sessionId, authenticated, path,
    productId: intOrNull(input.productId), categoryId: intOrNull(input.categoryId),
    deviceCategory: typeof input.deviceCategory === "string" && DEVICES.has(input.deviceCategory) ? input.deviceCategory : null,
    utmSource: token(input.utmSource), utmMedium: token(input.utmMedium), utmCampaign: token(input.utmCampaign),
    referrerHost,
    // Search text is never stored; only its length, to measure engagement.
    searchLength: name === "search" && typeof input.searchText === "string" ? Math.min(input.searchText.length, 200) : null,
  };
}
