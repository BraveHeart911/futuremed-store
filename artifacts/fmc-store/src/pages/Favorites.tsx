import { useEffect } from "react";
import { Link } from "wouter";
import { useQuery } from "@tanstack/react-query";
import { Heart, Trash2, AlertCircle, RefreshCw } from "lucide-react";
import type { Product } from "@workspace/api-client-react";
import { apiBase, useL } from "@/lib/l";
import { useFavorites } from "@/lib/favorites";
import { Skeleton } from "@/components/ui/skeleton";
import { ProductCard } from "@/components/ProductCard";

/**
 * Guest favorites. Ids live only on this device; every card is rebuilt from the public catalogue, so an id
 * that is not published is never rendered and is pruned from storage.
 */
export default function Favorites() {
  const L = useL();
  const fav = useFavorites();
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["products", "favorites-source"],
    queryFn: async () => {
      const r = await fetch(`${apiBase}/api/products`, { headers: { Accept: "application/json" } });
      if (!r.ok) throw new Error(String(r.status));
      return (await r.json()) as Product[];
    },
    enabled: fav.count > 0,
  });
  useEffect(() => { if (data) fav.prune(data.map((p) => p.id)); }, [data]); // eslint-disable-line react-hooks/exhaustive-deps
  const items = (data ?? []).filter((p) => fav.ids.includes(p.id)).sort((a, b) => fav.ids.indexOf(a.id) - fav.ids.indexOf(b.id));

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 md:py-10">
      <header className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold md:text-4xl">{L("المفضلة", "Favorites")}</h1>
          <p className="mt-1 text-sm text-muted-foreground">{L("تُحفظ على هذا الجهاز فقط ولا تتطلب حسابًا.", "Saved on this device only; no account needed.")}</p>
        </div>
        {items.length > 0 && (
          <button onClick={() => items.forEach((p) => fav.remove(p.id))} className="inline-flex h-11 items-center gap-2 rounded-xl border bg-white px-4 text-sm font-medium hover:bg-secondary" data-testid="button-clear-favorites">
            <Trash2 className="h-4 w-4" />{L("مسح المفضلة", "Clear favorites")}
          </button>
        )}
      </header>

      {fav.count > 0 && isError ? (
        <div role="alert" className="flex flex-col items-center gap-3 rounded-2xl border border-destructive/30 bg-destructive/5 p-6 text-center">
          <AlertCircle className="h-6 w-6 text-destructive" />
          <p className="text-sm">{L("تعذر تحميل المفضلة.", "Could not load favorites.")}</p>
          <button onClick={() => refetch()} className="inline-flex h-10 items-center gap-2 rounded-full border bg-white px-4 text-sm font-medium"><RefreshCw className="h-4 w-4" />{L("إعادة المحاولة", "Retry")}</button>
        </div>
      ) : fav.count > 0 && isLoading ? (
        <div className="grid grid-cols-1 gap-3 min-[340px]:grid-cols-2 sm:gap-4 md:grid-cols-3 xl:grid-cols-4">
          {Array.from({ length: Math.min(fav.count, 4) }).map((_, i) => <Skeleton key={i} className="aspect-[3/4] rounded-2xl" />)}
        </div>
      ) : items.length === 0 ? (
        <div className="flex flex-col items-center rounded-2xl border border-dashed bg-white px-6 py-14 text-center" data-testid="status-favorites-empty">
          <span className="mb-4 grid h-14 w-14 place-items-center rounded-full bg-secondary text-primary"><Heart className="h-6 w-6" /></span>
          <p className="font-semibold">{L("لا توجد منتجات في المفضلة", "No favorites yet")}</p>
          <p className="mt-1 max-w-sm text-sm text-muted-foreground">{L("اضغط على رمز القلب في أي منتج لحفظه هنا.", "Tap the heart on any product to save it here.")}</p>
          <Link href="/shop" className="mt-5 inline-flex h-11 items-center rounded-full bg-primary px-6 text-sm font-semibold text-primary-foreground" data-testid="link-favorites-shop">{L("تصفح المتجر", "Browse the shop")}</Link>
        </div>
      ) : (
        <ul className="grid grid-cols-1 gap-3 min-[340px]:grid-cols-2 sm:gap-4 md:grid-cols-3 xl:grid-cols-4" data-testid="grid-favorites">
          {items.map((p) => <li key={p.id} className="min-w-0"><ProductCard product={p} /></li>)}
        </ul>
      )}
    </div>
  );
}
