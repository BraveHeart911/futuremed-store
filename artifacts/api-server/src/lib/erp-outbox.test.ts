import { test } from "node:test";
import assert from "node:assert/strict";
import { applyAttempt, backoffMs, mockAck, OutboxError, reconcile } from "./erp-outbox";

const now = new Date("2026-11-25T10:00:00Z");
const payload = { externalId: "FMC-1", revision: 0, idempotencyKey: "k1", lines: [{ itemBarcode: "6281234", quantity: 2, unitPriceMinor: 15000 }] };
const snapshot = { externalId: "FMC-1", revision: 0, idempotencyKey: "k1", lines: [{ barcode: "6281234", quantity: 2, unitPriceMinor: 15000 }] };

test("outbox: transient errors become retryable with exponential backoff, then failed at max attempts", () => {
  let job = { status: "previewed", attempts: 0, maxAttempts: 3, nextAttemptAt: null as Date | null };
  const t1 = applyAttempt(job, { kind: "transient_error", message: "timeout" }, now);
  assert.equal(t1.status, "retryable"); assert.equal(t1.attempts, 1);
  assert.equal(t1.nextAttemptAt!.getTime() - now.getTime(), backoffMs(1));
  assert.throws(() => applyAttempt({ ...job, ...t1 }, { kind: "transient_error", message: "x" }, now), (e: unknown) => e instanceof OutboxError && e.code === "too_early");
  job = { ...job, ...t1 };
  const later = new Date(t1.nextAttemptAt!.getTime() + 1);
  const t2 = applyAttempt(job, { kind: "transient_error", message: "x" }, later);
  assert.equal(t2.status, "retryable"); assert.equal(backoffMs(2), 2 * backoffMs(1));
  const t3 = applyAttempt({ ...job, ...t2 }, { kind: "transient_error", message: "x" }, new Date(later.getTime() + backoffMs(2) + 1));
  assert.equal(t3.status, "failed"); assert.equal(t3.attempts, 3);
});

test("outbox: permanent errors fail immediately; blocked/failed/reconciled jobs cannot be attempted", () => {
  assert.equal(applyAttempt({ status: "previewed", attempts: 0, maxAttempts: 5 }, { kind: "permanent_error", message: "rejected" }, now).status, "failed");
  for (const status of ["blocked", "failed", "reconciled", "pending"])
    assert.throws(() => applyAttempt({ status, attempts: 0, maxAttempts: 5 }, { kind: "ack", ack: mockAck(payload, 1) }, now), OutboxError);
});

test("outbox: backoff is capped", () => {
  assert.equal(backoffMs(30), 60 * 60_000);
});

test("reconcile: matching mocked ack reconciles; tampered quantity/price or missing ack are mismatches", () => {
  const ack = mockAck(payload, 7);
  assert.equal(ack.simulated, true); assert.equal(ack.erpReference, "SIMULATED-7");
  assert.deepEqual(reconcile(snapshot, ack), { matched: true, mismatches: [] });
  const q = reconcile(snapshot, mockAck(payload, 7, "quantity"));
  assert.equal(q.matched, false); assert.deepEqual(q.mismatches.map(m => m.field).sort(), ["quantity", "totalMinor"]);
  const p = reconcile(snapshot, mockAck(payload, 7, "price"));
  assert.deepEqual(p.mismatches.map(m => m.field).sort(), ["totalMinor", "unitPriceMinor"]);
  assert.equal(reconcile(snapshot, null).matched, false);
  assert.equal(reconcile({ ...snapshot, idempotencyKey: "other" }, ack).matched, false);
});
