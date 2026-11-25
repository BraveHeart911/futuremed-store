/**
 * Development-only ERP outbox state machine and reconciliation (pure, no I/O).
 * There is NO transport: "attempts" are dry-run simulations with mocked Smart Life acknowledgements.
 * Statuses: pending → previewed | blocked; previewed → retryable | failed | (acknowledged) ; acknowledged → reconciled.
 */
export type OutboxStatus = "pending" | "previewed" | "blocked" | "failed" | "retryable" | "reconciled";

export interface OutboxJob {
  status: OutboxStatus | string;
  attempts: number;
  maxAttempts: number;
}

export interface MockAck {
  /** Mocked ERP document reference. Clearly marked as simulated. */
  erpReference: string;
  externalId: string;
  revision: number;
  idempotencyKey: string;
  lines: { externalProductId: string; quantity: number; unitPriceMinor: number }[];
  totalMinor: number;
  simulated: true;
}

export type AttemptOutcome =
  | { kind: "ack"; ack: MockAck }
  | { kind: "transient_error"; message: string }
  | { kind: "permanent_error"; message: string };

export interface Transition { status: OutboxStatus; attempts: number; nextAttemptAt: Date | null; lastError: string | null; ack: MockAck | null }

export const BASE_BACKOFF_MS = 60_000;
export const MAX_BACKOFF_MS = 60 * 60_000;
export const backoffMs = (attempts: number) => Math.min(BASE_BACKOFF_MS * 2 ** Math.max(0, attempts - 1), MAX_BACKOFF_MS);

export class OutboxError extends Error {
  constructor(public code: "not_attemptable" | "too_early" | "not_acknowledged", message: string) { super(message); }
}

/** Applies one simulated attempt. Blocked, failed and reconciled jobs cannot be attempted. */
export function applyAttempt(job: OutboxJob & { nextAttemptAt?: Date | null }, outcome: AttemptOutcome, now: Date): Transition {
  if (job.status !== "previewed" && job.status !== "retryable") throw new OutboxError("not_attemptable", `Job in status ${job.status} cannot be attempted`);
  if (job.status === "retryable" && job.nextAttemptAt && now < job.nextAttemptAt) throw new OutboxError("too_early", "Retry is scheduled for later");
  const attempts = job.attempts + 1;
  if (outcome.kind === "ack") return { status: "previewed", attempts, nextAttemptAt: null, lastError: null, ack: outcome.ack };
  if (outcome.kind === "permanent_error" || attempts >= job.maxAttempts)
    return { status: "failed", attempts, nextAttemptAt: null, lastError: outcome.message, ack: null };
  return { status: "retryable", attempts, nextAttemptAt: new Date(now.getTime() + backoffMs(attempts)), lastError: outcome.message, ack: null };
}

export interface SnapshotLine { barcode: string | null; quantity: number; unitPriceMinor: number | null }
export interface Mismatch { field: string; line: number | null; expected: unknown; actual: unknown }

/** Compares the immutable Futuremed order snapshot with the (mocked) ERP acknowledgement, line by line. */
export function reconcile(order: { externalId: string; revision: number; idempotencyKey: string; lines: SnapshotLine[] }, ack: MockAck | null): { matched: boolean; mismatches: Mismatch[] } {
  if (!ack) return { matched: false, mismatches: [{ field: "ack", line: null, expected: "acknowledgement", actual: null }] };
  const m: Mismatch[] = [];
  const cmp = (field: string, line: number | null, expected: unknown, actual: unknown) => { if (expected !== actual) m.push({ field, line, expected, actual }); };
  cmp("externalId", null, order.externalId, ack.externalId);
  cmp("revision", null, order.revision, ack.revision);
  cmp("idempotencyKey", null, order.idempotencyKey, ack.idempotencyKey);
  cmp("lineCount", null, order.lines.length, ack.lines.length);
  let total = 0;
  order.lines.forEach((l, i) => {
    const a = ack.lines[i];
    total += (l.unitPriceMinor ?? 0) * l.quantity;
    if (!a) return;
    cmp("externalProductId", i + 1, l.barcode, a.externalProductId);
    cmp("quantity", i + 1, l.quantity, a.quantity);
    cmp("unitPriceMinor", i + 1, l.unitPriceMinor, a.unitPriceMinor);
  });
  cmp("totalMinor", null, total, ack.totalMinor);
  return { matched: m.length === 0, mismatches: m };
}

/** Builds a mocked acknowledgement that echoes the payload; `tamper` deliberately changes one value to exercise reconciliation. */
export function mockAck(p: { externalId: string; revision: number; idempotencyKey: string; lines: { itemBarcode: string | null; quantity: number; unitPriceMinor: number | null }[] }, jobId: number, tamper: null | "quantity" | "price" = null): MockAck {
  const lines = p.lines.map((l, i) => ({
    externalProductId: l.itemBarcode ?? "",
    quantity: tamper === "quantity" && i === 0 ? l.quantity + 1 : l.quantity,
    unitPriceMinor: tamper === "price" && i === 0 ? (l.unitPriceMinor ?? 0) + 100 : (l.unitPriceMinor ?? 0),
  }));
  return { erpReference: `SIMULATED-${jobId}`, externalId: p.externalId, revision: p.revision, idempotencyKey: p.idempotencyKey, lines,
    totalMinor: lines.reduce((s, l) => s + l.quantity * l.unitPriceMinor, 0), simulated: true };
}
