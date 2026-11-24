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
