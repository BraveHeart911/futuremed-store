import { useMemo, useState } from "react";
import { Link } from "wouter";
import { useQueryClient } from "@tanstack/react-query";
import { Check, Loader2, Plus, ShoppingCart } from "lucide-react";
import { useAddToCart, useListProducts, getListProductsQueryKey, getGetCartQueryKey, type Product } from "@workspace/api-client-react";
import { useI18n } from "@/lib/i18n";
import { useL } from "@/lib/l";
import { getSessionId } from "@/lib/session";
import { Price } from "@/components/ProductCard";
import { announceCartAdd } from "@/components/store/CartDrawer";
import { useToast } from "@/hooks/use-toast";

const simple = (p: Product) => p.purchasable && (p.variants ?? []).length === 0 && p.priceWithVat != null && p.inStock !== false;

/**
 * "Order them together": this product plus up to two published items, one from the same category and one featured
 * item from another category. Labelled as a suggestion, never as purchase history. Only single-price items qualify.
 */
export function OrderTogether({ product }: { product: Product }) {
  const { lang } = useI18n();
  const L = useL();
  const qc = useQueryClient();
  const { toast } = useToast();
  const sessionId = getSessionId();
  const all = useListProducts({ limit: 50 }, { query: { queryKey: getListProductsQueryKey({ limit: 50 }), staleTime: 60_000 } });
  const picks = useMemo(() => {
    const list = (all.data ?? []).filter((p) => p.id !== product.id && simple(p));
    const same = list.find((p) => p.categoryId === product.categoryId);
    const other = list.find((p) => p.categoryId !== product.categoryId && p.featured) ?? list.find((p) => p.categoryId !== product.categoryId);
    return [same, other].filter(Boolean) as Product[];
  }, [all.data, product]);
  const [off, setOff] = useState<Set<number>>(new Set());
  const { mutateAsync, isPending } = useAddToCart();
  if (!simple(product) || picks.length === 0) return null;

  const set = [product, ...picks];
  const chosen = set.filter((p) => p.id === product.id || !off.has(p.id));
  const total = chosen.reduce((s, p) => s + (p.priceWithVat ?? 0), 0);
  const name = (p: Product) => (lang === "ar" ? p.nameAr || p.name : p.nameEn || p.name);
  const addAll = async () => {
    try {
      for (const p of chosen) await mutateAsync({ data: { sessionId, productId: p.id, quantity: 1 } });
      await qc.invalidateQueries({ queryKey: getGetCartQueryKey({ sessionId }) });
      announceCartAdd(product.id);
    } catch {
      toast({ title: L("تعذرت الإضافة", "Could not add"), description: L("حاول مرة أخرى.", "Please try again."), variant: "destructive" });
    }
  };

  return (
    <section className="rounded-2xl border bg-white p-4 sm:p-5" aria-labelledby="pd-together" data-testid="section-order-together">
      <h2 id="pd-together" className="font-display font-semibold">{L("اطلبها معًا", "Order them together")}</h2>
      <p className="mt-0.5 text-xs text-muted-foreground">{L("اقتراحات من المتجر تُكمل طلبك؛ اختر ما تحتاجه.", "Store suggestions that complete your order; keep what you need.")}</p>
      <div className="mt-4 flex items-center gap-1.5 sm:gap-2.5">
        {set.map((p, i) => (
          <div key={p.id} className="flex min-w-0 flex-1 items-center gap-1.5 sm:gap-2.5">
            {i > 0 && <Plus className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />}
            <div className={`fm-card-plate relative aspect-square min-w-0 flex-1 overflow-hidden rounded-xl border transition-opacity ${p.id !== product.id && off.has(p.id) ? "opacity-35" : ""}`}>
              {p.imageUrl && <img src={p.imageUrl} alt="" className="h-full w-full object-contain p-1.5 mix-blend-multiply" loading="lazy" />}
            </div>
          </div>
        ))}
      </div>
      <ul className="mt-4 space-y-2">
        {set.map((p) => {
          const self = p.id === product.id; const on = self || !off.has(p.id);
          return (
            <li key={p.id}>
              <label className={`flex items-center gap-3 text-[13px] ${self ? "" : "cursor-pointer"}`}>
                <input type="checkbox" checked={on} disabled={self} data-testid={`check-together-${p.id}`}
                  onChange={() => setOff((s) => { const n = new Set(s); n.has(p.id) ? n.delete(p.id) : n.add(p.id); return n; })}
                  className="peer sr-only" />
                <span className={`grid h-5 w-5 shrink-0 place-items-center rounded-md border-2 ${on ? "border-primary bg-primary text-primary-foreground" : "border-input"} peer-focus-visible:ring-2 peer-focus-visible:ring-ring`}>{on && <Check className="h-3 w-3" strokeWidth={3} />}</span>
                <span className="min-w-0 flex-1">
                  {self ? <span className="font-semibold">{L("هذا المنتج: ", "This item: ")}</span> : null}
                  {self ? <span className="line-clamp-1 inline">{name(p)}</span> : <Link href={`/products/${p.id}`} className="line-clamp-1 hover:text-primary">{name(p)}</Link>}
                </span>
                <Price amount={p.priceWithVat!} className="shrink-0 font-semibold" />
              </label>
            </li>
          );
        })}
      </ul>
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t pt-4">
        <div>
          <p className="text-xs text-muted-foreground">{L(`الإجمالي لـ ${chosen.length} منتجات، شامل الضريبة`, `Total for ${chosen.length} items, incl. VAT`)}</p>
          <Price amount={total} className="font-display text-xl font-bold text-primary" />
        </div>
        <button type="button" onClick={addAll} disabled={isPending} className="fm-btn fm-btn-primary h-11 px-5 text-sm" data-testid="button-add-together">
          {isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <ShoppingCart className="h-4 w-4" />}{L(`أضف ${chosen.length} إلى السلة`, `Add ${chosen.length} to cart`)}
        </button>
      </div>
    </section>
  );
}
