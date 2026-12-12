import { useEffect, useState } from "react";
import { Link } from "wouter";
import { ArrowLeft, ArrowRight, Loader2, Search } from "lucide-react";
import { useListProducts, getListProductsQueryKey, type Product } from "@workspace/api-client-react";
import { useI18n } from "@/lib/i18n";
import { useL } from "@/lib/l";
import { Price } from "@/components/ProductCard";
import { getCategoryDisplay } from "@/lib/categories";

/** Debounces a value so typing does not fire a request per keystroke. */
export function useDebounced<T>(value: T, ms = 220) {
  const [v, setV] = useState(value);
  useEffect(() => { const t = setTimeout(() => setV(value), ms); return () => clearTimeout(t); }, [value, ms]);
  return v;
}

/**
 * Live product results while the visitor types (2+ characters): photo, name, category and VAT-inclusive price,
 * with a final row that opens the full results page. Uses the public product list endpoint only.
 */
export function SearchSuggest({ q, onPick, tone = "light", className = "" }: { q: string; onPick?: () => void; tone?: "light" | "panel"; className?: string }) {
  const { lang, dir } = useI18n();
  const L = useL();
  const term = useDebounced(q.trim());
  const enabled = term.length >= 2;
  const params = { search: term, limit: 6 };
  const res = useListProducts(params, { query: { enabled, queryKey: getListProductsQueryKey(params), staleTime: 60_000 } });
  const Arrow = dir === "rtl" ? ArrowLeft : ArrowRight;
  if (!enabled) return null;
  const items = (res.data ?? []) as Product[];
  const name = (p: Product) => (lang === "ar" ? p.nameAr || p.name : p.nameEn || p.name);
  const price = (p: Product) => {
    const v = (p.variants ?? []).filter((x) => x.priceWithVat != null).map((x) => x.priceWithVat as number);
    return v.length ? Math.min(...v) : p.priceWithVat ?? null;
  };
  return (
    <div role="listbox" aria-label={L("نتائج البحث", "Search results")} data-testid="panel-search-suggest"
      className={`overflow-hidden rounded-2xl border bg-white text-foreground shadow-[0_24px_60px_-20px_rgba(0,0,0,.35)] ${tone === "panel" ? "" : ""} ${className}`}>
      {res.isFetching && !items.length ? (
        <p className="flex items-center gap-2 px-4 py-4 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" />{L("جارٍ البحث…", "Searching…")}</p>
      ) : !items.length ? (
        <div className="px-4 py-5 text-sm">
          <p className="font-semibold">{L(`لا نتائج لـ "${term}"`, `No results for "${term}"`)}</p>
          <p className="mt-1 text-muted-foreground">{L("جرّب اسم الجهاز (Candela، Lutronic) أو المقاس (24 مم).", "Try a device name (Candela, Lutronic) or a size (24 mm).")}</p>
        </div>
      ) : (
        <ul className="max-h-[60vh] divide-y overflow-auto">
          {items.map((p) => {
            const pr = price(p);
            return (
              <li key={p.id} role="option" aria-selected="false">
                <Link href={`/products/${p.id}`} onClick={onPick} data-testid={`link-suggest-${p.id}`}
                  className="flex items-center gap-3 px-3 py-2.5 transition-colors hover:bg-[hsl(var(--secondary))] focus-visible:bg-[hsl(var(--secondary))] focus-visible:outline-none">
                  <span className="fm-card-plate grid h-14 w-14 shrink-0 place-items-center overflow-hidden rounded-xl border">
                    {p.imageUrl ? <img src={p.imageUrl} alt="" className="h-full w-full object-contain p-1 mix-blend-multiply" loading="lazy" /> : <Search className="h-4 w-4 text-muted-foreground" />}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="line-clamp-2 text-[13.5px] font-semibold leading-snug">{name(p)}</span>
                    <span className="mt-0.5 block truncate text-[11.5px] text-muted-foreground">{p.categoryName ? (lang === "ar" ? getCategoryDisplay(p.categoryName).nameAr : getCategoryDisplay(p.categoryName).nameEn) : null}</span>
                  </span>
                  {pr != null && (
                    <span className="shrink-0 text-end">
                      <Price amount={pr} className="block text-[13.5px] font-bold" />
                      <span className="block text-[10px] text-muted-foreground">{L("شامل الضريبة", "incl. VAT")}</span>
                    </span>
                  )}
                </Link>
              </li>
            );
          })}
        </ul>
      )}
      <Link href={`/shop?search=${encodeURIComponent(term)}`} onClick={onPick} data-testid="link-suggest-all"
        className="flex items-center justify-between gap-2 border-t bg-[hsl(var(--background))] px-4 py-3 text-sm font-semibold text-primary hover:bg-[hsl(var(--secondary))]">
        {L(`عرض كل النتائج لـ "${term}"`, `See all results for "${term}"`)}<Arrow className="h-4 w-4" />
      </Link>
    </div>
  );
}
