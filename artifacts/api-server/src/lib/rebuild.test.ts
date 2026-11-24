import { test } from "node:test";
import assert from "node:assert/strict";
import { SmartLifeDryRunAdapter } from "./erp-adapter";
import { rebuildImageUrls } from "./catalog-assets";
import { csrfFor, equalToken, hashToken, sessionFresh, IDLE_MS } from "./admin-security";

test("manifest registry has exactly 65 distinct images in 11 groups", () => {
  assert.equal(rebuildImageUrls.length, 65);
  assert.equal(new Set(rebuildImageUrls).size, 65);
  assert.equal(rebuildImageUrls.filter(x => x.endsWith("01-primary.webp")).length, 11);
});
test("session idle and absolute expiration are enforced", () => {
  const now = Date.now();
  assert.equal(sessionFresh(new Date(now), new Date(now + 100), now), true);
  assert.equal(sessionFresh(new Date(now - IDLE_MS), new Date(now + 100), now), false);
  assert.equal(sessionFresh(new Date(now), new Date(now), now), false);
});
test("CSRF is stable per session, differs across rotated sessions, and constant length", () => {
  assert.equal(equalToken(csrfFor("one"), csrfFor("one")), true);
  assert.equal(equalToken(csrfFor("one"), csrfFor("two")), false);
  assert.equal(equalToken("", csrfFor("one")), false);
  assert.equal(hashToken("one").length, 64);
});
test("ERP dry run is deterministic, validates money, and cannot send", async () => {
  const adapter = new SmartLifeDryRunAdapter();
  const fixture = { externalId: "test-only", revision: 1, lines: [{ externalProductId: "fixture-only", quantity: 2, unitPriceMinor: 1234 }] };
  assert.equal(adapter.status().connected, false);
  assert.equal(adapter.previewOrder(fixture).totalMinor, 2468);
  assert.equal(adapter.previewOrder(fixture).sent, false);
  assert.equal(adapter.previewOrder(fixture).idempotencyKey, adapter.previewOrder(fixture).idempotencyKey);
  assert.throws(() => adapter.previewOrder({ ...fixture, lines: [{ ...fixture.lines[0], unitPriceMinor: NaN }] }));
  await assert.rejects(adapter.sendOrder(fixture), /disabled/);
});
