// Product ids this browser viewed recently (newest first). Local only; never sent to the server.
const KEY = "fmc_recent_products";
export function readRecent(): number[] {
  try { const v = JSON.parse(localStorage.getItem(KEY) || "[]"); return Array.isArray(v) ? v.filter((n) => Number.isInteger(n)) : []; } catch { return []; }
}
export function pushRecent(id: number) {
  try { localStorage.setItem(KEY, JSON.stringify([id, ...readRecent().filter((x) => x !== id)].slice(0, 12))); } catch { /* storage unavailable */ }
}
