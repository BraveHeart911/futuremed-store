import { useContext, useSyncExternalStore } from "react";
import { DraftPreviewContext } from "./draft-preview";

/**
 * Guest favorites, stored only on this device (localStorage) as a list of public product ids.
 * Nothing is synced to the server and no personal data is stored. The favorites page re-reads every id
 * from the public API, so an id that is not (or no longer) published is never shown and is pruned.
 */
const KEY = "fmc_favorites_v1";
const listeners = new Set<() => void>();
let cache: number[] | null = null;

function read(): number[] {
  if (cache) return cache;
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    cache = Array.isArray(raw) ? [...new Set(raw.filter((n): n is number => Number.isInteger(n) && n > 0))].slice(0, 200) : [];
  } catch {
    cache = [];
  }
  return cache;
}

function write(ids: number[]) {
  cache = ids;
  try { localStorage.setItem(KEY, JSON.stringify(ids)); } catch { /* storage full or blocked: keep in memory */ }
  listeners.forEach((l) => l());
}

if (typeof window !== "undefined") {
  window.addEventListener("storage", (e) => { if (e.key === KEY) { cache = null; listeners.forEach((l) => l()); } });
}

const subscribe = (l: () => void) => { listeners.add(l); return () => listeners.delete(l); };

export function useFavorites() {
  const preview=useContext(DraftPreviewContext);
  const ids = useSyncExternalStore(subscribe, read, () => [] as number[]);
  if(preview.active)return {ids:preview.favorites,count:preview.favorites.length,has:(id:number)=>preview.favorites.includes(id),toggle:preview.toggleFavorite,remove:preview.removeFavorite,prune:(_keep:number[])=>{}};
  return {
    ids,
    count: ids.length,
    has: (id: number) => ids.includes(id),
    toggle: (id: number) => write(ids.includes(id) ? ids.filter((x) => x !== id) : [id, ...ids]),
    remove: (id: number) => write(ids.filter((x) => x !== id)),
    /** Drops ids the public API no longer returns (unpublished/removed). */
    prune: (keep: number[]) => { const next = ids.filter((x) => keep.includes(x)); if (next.length !== ids.length) write(next); },
  };
}
