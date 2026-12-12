import { useMemo } from "react";
import { useListProducts, getListProductsQueryKey } from "@workspace/api-client-react";
import { useL } from "@/lib/l";
import { readRecent } from "@/lib/recently-viewed";
import { ProductCard } from "@/components/ProductCard";

/** Products this browser opened recently, as a swipeable rail. Hidden until there is something to show. */
export function RecentlyViewed({ excludeId, className = "" }: { excludeId?: number; className?: string }) {
  const L = useL();
  const ids = useMemo(() => readRecent().filter((id) => id !== excludeId).slice(0, 8), [excludeId]);
  const all = useListProducts({ limit: 50 }, { query: { enabled: ids.length > 0, queryKey: getListProductsQueryKey({ limit: 50 }), staleTime: 60_000 } });
  const list = ids.map((id) => (all.data ?? []).find((p) => p.id === id)).filter(Boolean) as NonNullable<typeof all.data>;
  if (list.length === 0) return null;
  return (
    <section className={className} aria-labelledby="recent-title" data-testid="section-recently-viewed">
      <div className="fm-container">
        <h2 id="recent-title" className="mb-4 font-display text-lg font-bold md:mb-6 md:text-2xl">{L("شاهدتها مؤخرًا", "Recently viewed")}</h2>
        <ul className="fm-rail auto-cols-[46%] sm:auto-cols-[31%] lg:auto-cols-[calc((100%-3*1.25rem)/4)] lg:gap-5">
          {list.map((p) => <li key={p.id} className="min-w-0"><ProductCard product={p} /></li>)}
        </ul>
      </div>
    </section>
  );
}
