/**
 * Transactional store-credit operations. Every write locks the company row first, so concurrent
 * operations on one wallet serialise and the balance can never be driven below zero.
 * The ledger itself is append-only at the database level (trigger), so corrections are new rows.
 */
import type { PoolClient } from "pg";
import { pool } from "@workspace/db";
import { qualifyingSpendHalalas, referralAction, toHalalas, toSar } from "./commerce-rules";

export class WalletError extends Error {
  constructor(public code: "company_not_found" | "insufficient_balance" | "invalid_amount", message: string) { super(message); }
}

export interface LedgerEntry {
  companyId: number;
  kind: "referral_credit" | "redemption" | "reversal" | "adjustment";
  amount: number;
  idempotencyKey: string;
  note?: string | null;
  orderId?: number | null;
  referralId?: number | null;
}

export async function balanceOf(client: PoolClient, companyId: number): Promise<number> {
  const { rows } = await client.query("SELECT coalesce(sum(amount),0)::text AS b FROM wallet_ledger WHERE company_id = $1", [companyId]);
  return toSar(toHalalas(rows[0].b));
}

/** Must be called inside a transaction. Returns created=false when the idempotency key was already used. */
export async function appendLedger(client: PoolClient, e: LedgerEntry): Promise<{ created: boolean; balance: number }> {
  if (!Number.isFinite(e.amount)) throw new WalletError("invalid_amount", "Invalid amount");
  const lock = await client.query("SELECT id FROM companies WHERE id = $1 FOR UPDATE", [e.companyId]);
  if (!lock.rowCount) throw new WalletError("company_not_found", "Company not found");
  const dup = await client.query("SELECT 1 FROM wallet_ledger WHERE idempotency_key = $1", [e.idempotencyKey]);
  if (dup.rowCount) return { created: false, balance: await balanceOf(client, e.companyId) };
  const before = await balanceOf(client, e.companyId);
  const after = toHalalas(before) + toHalalas(e.amount);
  if (after < 0) throw new WalletError("insufficient_balance", "Operation would make the wallet balance negative");
  await client.query(`INSERT INTO wallet_ledger(company_id, kind, amount, idempotency_key, note, order_id, referral_id)
    VALUES($1,$2,$3,$4,$5,$6,$7)`, [e.companyId, e.kind, toSar(toHalalas(e.amount)), e.idempotencyKey, e.note ?? null, e.orderId ?? null, e.referralId ?? null]);
  return { created: true, balance: toSar(after) };
}

export async function withTransaction<T>(fn: (c: PoolClient) => Promise<T>, existing?: PoolClient): Promise<T> {
  if (existing) return fn(existing);
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const out = await fn(client);
    await client.query("COMMIT");
    return out;
  } catch (e) {
    await client.query("ROLLBACK").catch(() => undefined);
    throw e;
  } finally { client.release(); }
}

export type ReferralSyncResult =
  | { kind: "no_company" } | { kind: "no_referral" } | { kind: "disabled" }
  | { kind: "none" } | { kind: "credited"; amount: number } | { kind: "reversed"; amount: number; capped: boolean } | { kind: "duplicate" };

/**
 * Re-evaluates the referral of the company that owns `orderId` after a payment/settlement/refund event.
 * Company ownership comes only from verified links (orders.company_id or a verified order claim),
 * never from submitted email/phone. Issuance is gated by referral_settings.enabled.
 */
export async function syncReferralForOrder(client: PoolClient, orderId: number): Promise<ReferralSyncResult> {
  const own = await client.query(`SELECT coalesce(o.company_id, oc.company_id) AS company_id
    FROM orders o LEFT JOIN order_claims oc ON oc.order_id = o.id WHERE o.id = $1`, [orderId]);
  const companyId: number | null = own.rows[0]?.company_id ?? null;
  if (companyId == null) return { kind: "no_company" };
  const ref = await client.query("SELECT id, referrer_company_id FROM referrals WHERE referred_company_id = $1 FOR UPDATE", [companyId]);
  if (!ref.rowCount) return { kind: "no_referral" };
  const settings = (await client.query("SELECT reward_sar::text, threshold_sar::text, enabled FROM referral_settings WHERE id = 1")).rows[0];
  if (!settings?.enabled) return { kind: "disabled" };
  const referralId: number = ref.rows[0].id;
  const referrerId: number = ref.rows[0].referrer_company_id;
  const orders = (await client.query(`SELECT o.payment_status, o.status, o.settled_at, o.subtotal::text, o.discount_total::text, o.refunded_amount::text
    FROM orders o LEFT JOIN order_claims oc ON oc.order_id = o.id WHERE coalesce(o.company_id, oc.company_id) = $1`, [companyId])).rows;
  const spendH = qualifyingSpendHalalas(orders.map(o => ({
    paymentStatus: o.payment_status, status: o.status, settledAt: o.settled_at,
    subtotal: o.subtotal == null ? null : Number(o.subtotal), discountTotal: o.discount_total == null ? null : Number(o.discount_total),
    refundedAmount: o.refunded_amount == null ? null : Number(o.refunded_amount),
  })));
  const ledger = (await client.query("SELECT kind, amount::float AS amount FROM wallet_ledger WHERE referral_id = $1", [referralId])).rows;
  const action = referralAction(referralId, spendH, Number(settings.threshold_sar), Number(settings.reward_sar), ledger);
  if (action.kind === "none") return { kind: "none" };
  if (action.kind === "credit") {
    const r = await appendLedger(client, { companyId: referrerId, kind: "referral_credit", amount: action.amount, idempotencyKey: action.idempotencyKey, referralId, orderId, note: "Referral reward" });
    if (r.created) await client.query("UPDATE referrals SET status = 'rewarded' WHERE id = $1", [referralId]);
    return r.created ? { kind: "credited", amount: action.amount } : { kind: "duplicate" };
  }
  // Reversal: never push the referrer below zero; if credit was already spent, reverse what remains and note it.
  await client.query("SELECT id FROM companies WHERE id = $1 FOR UPDATE", [referrerId]);
  const balance = await balanceOf(client, referrerId);
  const amount = -Math.min(-action.amount, Math.max(0, balance));
  const capped = amount !== action.amount;
  const r = await appendLedger(client, { companyId: referrerId, kind: "reversal", amount, idempotencyKey: action.idempotencyKey, referralId, orderId,
    note: capped ? `Referral reversal capped at available balance (requested ${-action.amount} SAR)` : "Referral reversal after refund" });
  if (r.created) await client.query("UPDATE referrals SET status = 'reversed' WHERE id = $1", [referralId]);
  return r.created ? { kind: "reversed", amount, capped } : { kind: "duplicate" };
}

// ------------------------------------------------------------ redemption (core only; not customer-enabled)
export class RedemptionError extends Error {
  constructor(public code: "identity_required" | "order_not_owned" | "order_not_redeemable" | "invalid_amount" | "exceeds_order", message: string) { super(message); }
}

/**
 * Applies store credit to an order of the verified customer's own company. NOT exposed to any route yet:
 * customer authentication is disabled, so there is no verified identity and guests can never redeem.
 * Ledger entry is negative ("redemption"), idempotent per key, and can never push the balance below zero.
 */
export async function redeemForOrder(client: PoolClient,
  identity: { verified: boolean; companyId: number | null },
  r: { orderId: number; amount: number; idempotencyKey: string }): Promise<{ created: boolean; balance: number; walletApplied: number }> {
  if (!identity.verified || identity.companyId == null) throw new RedemptionError("identity_required", "A verified customer identity is required");
  const amountH = toHalalas(r.amount);
  if (!Number.isFinite(r.amount) || amountH <= 0) throw new RedemptionError("invalid_amount", "Invalid amount");
  const o = (await client.query(`SELECT o.id, coalesce(o.company_id, oc.company_id) AS company_id, o.payment_status, o.status,
      o.total::text AS total, coalesce(o.wallet_applied,0)::text AS applied
    FROM orders o LEFT JOIN order_claims oc ON oc.order_id = o.id WHERE o.id = $1 FOR UPDATE OF o`, [r.orderId])).rows[0];
  if (!o || o.company_id !== identity.companyId) throw new RedemptionError("order_not_owned", "Order does not belong to this customer");
  const dup = await client.query("SELECT 1 FROM wallet_ledger WHERE idempotency_key = $1", [r.idempotencyKey]);
  if (dup.rowCount) return { created: false, balance: await balanceOf(client, identity.companyId), walletApplied: toSar(toHalalas(o.applied)) };
  if (o.payment_status !== "unpaid" || ["cancelled", "refunded", "reversed"].includes(o.status)) throw new RedemptionError("order_not_redeemable", "Order cannot take store credit");
  const appliedH = toHalalas(o.applied) + amountH;
  if (appliedH > toHalalas(o.total)) throw new RedemptionError("exceeds_order", "Store credit cannot exceed the order total");
  const out = await appendLedger(client, { companyId: identity.companyId, kind: "redemption", amount: -toSar(amountH), idempotencyKey: r.idempotencyKey, orderId: r.orderId, note: "Store credit applied to order" });
  if (out.created) await client.query("UPDATE orders SET wallet_applied = $2 WHERE id = $1", [r.orderId, toSar(appliedH)]);
  return { ...out, walletApplied: toSar(appliedH) };
}

/** Returns all store credit applied to an order (e.g. cancellation). Positive "reversal" entry, at most once per order. */
export async function reverseRedemptionsForOrder(client: PoolClient, orderId: number): Promise<{ created: boolean; amount: number }> {
  const o = (await client.query("SELECT id FROM orders WHERE id = $1 FOR UPDATE", [orderId])).rows[0];
  if (!o) throw new RedemptionError("order_not_owned", "Order not found");
  const rows = (await client.query(`SELECT company_id, sum(amount)::text AS net FROM wallet_ledger
    WHERE order_id = $1 AND (kind = 'redemption' OR (kind = 'reversal' AND referral_id IS NULL)) GROUP BY company_id`, [orderId])).rows;
  let total = 0, created = false;
  for (const row of rows) {
    const netH = toHalalas(row.net);
    if (netH >= 0) continue;
    const res = await appendLedger(client, { companyId: row.company_id, kind: "reversal", amount: toSar(-netH), idempotencyKey: `redemption-reversal:${orderId}:${row.company_id}`, orderId, note: "Store credit returned after order cancellation" });
    if (res.created) { created = true; total += -netH; }
  }
  if (created) await client.query("UPDATE orders SET wallet_applied = 0 WHERE id = $1", [orderId]);
  return { created, amount: toSar(total) };
}

// ------------------------------------------------------------ settlement event pipeline
export type SettlementEvent = "payment_confirmed" | "settled" | "refunded" | "cancelled" | "status_changed";

/**
 * Single entry point for order lifecycle events that can affect store credit. Runs inside the caller's transaction.
 * - Referral rewards: re-evaluated on every event; with the programme disabled nothing is issued, and when enabled a
 *   reward is credited at most once (idempotency key per referral) and reversed at most once after refunds.
 * - Store-credit redemptions: returned to the wallet once when an order is cancelled.
 * Self and duplicate referrals cannot exist (DB check + unique constraint); no customer-facing codes are issued here.
 */
export async function handleSettlementEvent(client: PoolClient, orderId: number, event: SettlementEvent) {
  const redemption = event === "cancelled" ? await reverseRedemptionsForOrder(client, orderId) : null;
  const referral = await syncReferralForOrder(client, orderId);
  return { event, referral, redemption };
}

// ------------------------------------------------------------ customer order history (foundation; blocked pending OTP)
/**
 * Order history for a verified customer's company: orders created by that company plus guest orders claimed through a
 * verified claim. NOT exposed to any route: customer sign-in (OTP) is not configured, so no verified identity exists.
 * Guests (unverified) always get identity_required; email/phone are never used to infer ownership.
 */
export async function orderHistoryForCompany(client: PoolClient, identity: { verified: boolean; companyId: number | null }) {
  if (!identity.verified || identity.companyId == null) throw new RedemptionError("identity_required", "A verified customer identity is required");
  const { rows } = await client.query(`SELECT o.id, o.order_number AS "orderNumber", o.created_at AS "createdAt", o.status,
      o.payment_status AS "paymentStatus", o.total::float AS total, (o.company_id IS NULL) AS claimed
    FROM orders o LEFT JOIN order_claims oc ON oc.order_id = o.id
    WHERE coalesce(o.company_id, oc.company_id) = $1 ORDER BY o.id DESC LIMIT 200`, [identity.companyId]);
  return rows as { id: number; orderNumber: string; createdAt: Date; status: string; paymentStatus: string; total: number; claimed: boolean }[];
}
