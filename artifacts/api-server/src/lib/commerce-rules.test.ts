import { test } from "node:test";
import assert from "node:assert/strict";
import {
  attributionError, evaluateCoupons, qualifyingSpendHalalas, referralAction, sanitizeAnalyticsEvent,
  walletBalance, type CouponRule,
} from "./commerce-rules";

const base: CouponRule = {
  id: 1, code: "A", kind: "percent", value: 10, productIds: null, categoryIds: null, minOrderSar: null,
  startsAt: null, endsAt: null, usageLimit: null, perCompanyLimit: null, stackable: false, active: true,
};
const lines = [{ productId: 1, categoryId: 1, subtotal: 1000 }, { productId: 2, categoryId: 2, subtotal: 500 }];
const now = new Date("2026-11-24T12:00:00Z");
const none = new Map();

test("coupon: percent and fixed, targeting and snapshot totals", () => {
  const r = evaluateCoupons([base], lines, now, none, null);
  assert.ok(r.ok); assert.equal(r.discountTotal, 150); assert.equal(r.total, 1350);
  const t = evaluateCoupons([{ ...base, categoryIds: [2] }], lines, now, none, null);
  assert.ok(t.ok); assert.equal(t.discountTotal, 50);
  const f = evaluateCoupons([{ ...base, kind: "fixed", value: 5000 }], lines, now, none, null);
  assert.ok(f.ok); assert.equal(f.total, 0, "discount never exceeds subtotal");
});
test("coupon: dates, activation, minimum and limits are enforced", () => {
  assert.deepEqual(evaluateCoupons([{ ...base, active: false }], lines, now, none, null), { ok: false, reason: "inactive" });
  assert.equal((evaluateCoupons([{ ...base, startsAt: new Date("2026-12-01") }], lines, now, none, null) as { reason: string }).reason, "not_started");
  assert.equal((evaluateCoupons([{ ...base, endsAt: now }], lines, now, none, null) as { reason: string }).reason, "expired");
  assert.equal((evaluateCoupons([{ ...base, minOrderSar: 2000 }], lines, now, none, null) as { reason: string }).reason, "minimum_not_met");
  const used = new Map([[1, { total: 5, byCompany: 1 }]]);
  assert.equal((evaluateCoupons([{ ...base, usageLimit: 5 }], lines, now, used, 9) as { reason: string }).reason, "usage_limit");
  assert.equal((evaluateCoupons([{ ...base, perCompanyLimit: 1 }], lines, now, used, 9) as { reason: string }).reason, "company_limit");
  assert.equal((evaluateCoupons([{ ...base, perCompanyLimit: 1 }], lines, now, none, null) as { reason: string }).reason, "account_required");
});
test("coupon: stacking only when every coupon is stackable", () => {
  const b = { ...base, id: 2, code: "B", kind: "fixed" as const, value: 100 };
  assert.equal((evaluateCoupons([base, b], lines, now, none, null) as { reason: string }).reason, "not_stackable");
  const s = evaluateCoupons([{ ...base, stackable: true }, { ...b, stackable: true }], lines, now, none, null);
  assert.ok(s.ok); assert.equal(s.discountTotal, 250); assert.equal(s.applied.length, 2);
  assert.equal((evaluateCoupons([base, base], lines, now, none, null) as { reason: string }).reason, "duplicate_coupon");
});

const paid = (subtotal: number, extra = {}) => ({ paymentStatus: "paid", status: "completed", settledAt: now, subtotal, discountTotal: 0, refundedAmount: 0, ...extra });
test("referral: qualifying spend excludes unpaid, unsettled, cancelled and refunds; uses post-discount pre-VAT", () => {
  const spend = qualifyingSpendHalalas([
    paid(6000, { discountTotal: 500 }), paid(5000, { refundedAmount: 1000 }),
    paid(9000, { paymentStatus: "unpaid" }), paid(9000, { settledAt: null }), paid(9000, { status: "cancelled" }),
  ]);
  assert.equal(spend, (5500 + 4000) * 100);
});
test("referral: credit once at threshold, reverse once after refunds, never double", () => {
  assert.deepEqual(referralAction(7, 999_999, 10000, 500, []), { kind: "none" });
  const c = referralAction(7, 1_000_000, 10000, 500, []);
  assert.deepEqual(c, { kind: "credit", amount: 500, idempotencyKey: "referral:7:credit" });
  assert.deepEqual(referralAction(7, 2_000_000, 10000, 500, [{ kind: "referral_credit", amount: 500 }]), { kind: "none" });
  const r = referralAction(7, 500_000, 10000, 500, [{ kind: "referral_credit", amount: 500 }]);
  assert.deepEqual(r, { kind: "reversal", amount: -500, idempotencyKey: "referral:7:reversal" });
  const after = [{ kind: "referral_credit", amount: 500 }, { kind: "reversal", amount: -500 }];
  assert.deepEqual(referralAction(7, 2_000_000, 10000, 500, after), { kind: "none" });
  assert.equal(walletBalance(after), 0);
});
test("referral: self, duplicate, duplicate identity and circular attributions rejected", () => {
  const by = new Map([[2, 1], [3, 2]]);
  const id = new Map<number, string | null>([[1, "cr-1"], [4, "cr-1"], [5, null]]);
  assert.equal(attributionError(1, 1, by, id), "self_referral");
  assert.equal(attributionError(5, 2, by, id), "already_referred");
  assert.equal(attributionError(1, 4, by, id), "duplicate_identity");
  assert.equal(attributionError(3, 1, by, id), "circular_referral");
  assert.equal(attributionError(1, 5, by, id), null);
});
test("analytics: PII and raw search text are never stored", () => {
  const ev = sanitizeAnalyticsEvent({
    name: "search", visitorId: "v_1", sessionId: "s_1", searchText: "Mohammed 0551234567 a@b.com",
    email: "a@b.com", phone: "0551234567", ip: "1.2.3.4", path: "/shop?q=a@b.com",
    referrer: "https://google.com/search?q=secret", deviceCategory: "mobile",
  }, false)!;
  const blob = JSON.stringify(ev);
  for (const pii of ["a@b.com", "0551234567", "1.2.3.4", "Mohammed", "secret"]) assert.ok(!blob.includes(pii), pii);
  assert.equal(ev.searchLength, 27); assert.equal(ev.path, "/shop"); assert.equal(ev.referrerHost, "google.com");
  assert.equal(ev.authenticated, false);
  assert.equal(sanitizeAnalyticsEvent({ name: "keystroke", visitorId: "v", sessionId: "s" }, false), null);
  assert.equal(sanitizeAnalyticsEvent({ name: "page_view", visitorId: "a@b.com", sessionId: "s" }, false), null);
  assert.equal(sanitizeAnalyticsEvent({ name: "login", visitorId: "v", sessionId: "s" }, true)!.authenticated, true);
});
