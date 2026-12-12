import { useEffect, useMemo, useState } from "react";
import { Link } from "wouter";
import { useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, Minus, Plus, ShoppingBag, Trash2, X } from "lucide-react";
import {
  useGetCart, getGetCartQueryKey, useUpdateCartItem, useRemoveCartItem, useAddToCart, useListProducts, getListProductsQueryKey, type Product,
} from "@workspace/api-client-react";
import { Sheet, SheetContent, SheetTitle, SheetDescription, SheetClose } from "@/components/ui/sheet";
import { useI18n } from "@/lib/i18n";
import { useL } from "@/lib/l";
import { getSessionId } from "@/lib/session";
import { Price } from "@/components/ProductCard";

const EVENT = "fmc:cart-added";

/** Call after a successful add to cart: opens the slide-in cart on the current page. */
export function announceCartAdd(productId: number) {
  window.dispatchEvent(new CustomEvent(EVENT, { detail: { productId } }));
}

/**
 * Slide-in cart: confirms the add, lets the buyer adjust quantities, shows the subtotal, and suggests other
 * published items from the same category ("you may also need" — not a purchase-history claim).
 */
export function CartDrawer() {
  const { lang, dir } = useI18n();
  const L = useL();
  const qc = useQueryClient();
  const sessionId = getSessionId();
  const [open, setOpen] = useState(false);
  const [added, setAdded] = useState<number | null>(null);

  useEffect(() => {
    const h = (e: Event) => { setAdded((e as CustomEvent).detail?.productId ?? null); setOpen(true); };
    window.addEventListener(EVENT, h);
    return () => window.removeEventListener(EVENT, h);
  }, []);

  const cart = useGetCart({ sessionId }, { query: { enabled: open, queryKey: getGetCartQueryKey({ sessionId }) } });
  const refresh = () => qc.invalidateQueries({ queryKey: getGetCartQueryKey({ sessionId }) });
  const { mutate: update, isPending: updating } = useUpdateCartItem();
  const { mutate: remove, isPending: removing } = useRemoveCartItem();
  const { mutate: add, isPending: adding } = useAddToCart();

  const all = useListProducts({ limit: 50 }, { query: { enabled: open, queryKey: getListProductsQueryKey({ limit: 50 }), staleTime: 60_000 } });
  const items = cart.data?.items ?? [];
  const addedProduct = (all.data ?? []).find((p) => p.id === added);
  const suggestions = useMemo(() => {
    const inCart = new Set(items.map((i) => i.productId));
    const list = (all.data ?? []).filter((p) => !inCart.has(p.id) && p.purchasable && (p.variants ?? []).length === 0 && p.price != null);
    const same = addedProduct ? list.filter((p) => p.categoryId === addedProduct.categoryId) : [];
    return [...same, ...list.filter((p) => !same.includes(p) && p.featured)].slice(0, 3);
  }, [all.data, items, addedProduct]);

  const name = (p: { nameAr?: string | null; nameEn?: string | null; name: string }) => (lang === "ar" ? p.nameAr || p.name : p.nameEn || p.name);
  const nameOf = (productId: number, fallback: string) => { const p = (all.data ?? []).find((x) => x.id === productId); return p ? name(p) : fallback; };
  const busy = updating || removing;

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetContent side={dir === "rtl" ? "left" : "right"} hideClose className="flex w-full flex-col gap-0 p-0 sm:max-w-[440px]" data-testid="drawer-cart">
        <div className="flex items-center gap-3 border-b px-5 py-4" style={{ paddingTop: "calc(1rem + env(safe-area-inset-top))" }}>
          <span className="grid h-9 w-9 place-items-center rounded-full bg-[hsl(var(--secondary))] text-primary"><CheckCircle2 className="h-5 w-5" /></span>
          <div className="min-w-0 flex-1">
            <SheetTitle className="font-display text-base">{added ? L("تمت الإضافة إلى السلة", "Added to your cart") : L("سلة التسوق", "Your cart")}</SheetTitle>
            <SheetDescription className="text-xs">{L(`${cart.data?.itemCount ?? 0} قطعة في السلة`, `${cart.data?.itemCount ?? 0} item(s) in your cart`)}</SheetDescription>
          </div>
          <SheetClose className="grid h-10 w-10 place-items-center rounded-full hover:bg-muted" aria-label={L("إغلاق", "Close")}><X className="h-5 w-5" /></SheetClose>
        </div>

        <div className="flex-1 overflow-auto">
          {items.length === 0 ? (
            <div className="grid place-items-center px-6 py-16 text-center text-sm text-muted-foreground"><ShoppingBag className="mb-3 h-8 w-8" />{L("السلة فارغة", "Your cart is empty")}</div>
          ) : (
            <ul className="divide-y">
              {items.map((it) => (
                <li key={it.id} className={`flex gap-3 px-5 py-4 transition-colors ${it.productId === added ? "bg-[hsl(var(--secondary))]/50" : ""}`} data-testid={`row-drawer-${it.id}`}>
                  <span className="fm-card-plate grid h-[72px] w-[72px] shrink-0 place-items-center overflow-hidden rounded-xl border">
                    {it.productImageUrl && <img src={it.productImageUrl} alt="" className="h-full w-full object-contain p-1.5 mix-blend-multiply" />}
                  </span>
                  <div className="min-w-0 flex-1">
                    <Link href={`/products/${it.productId}`} onClick={() => setOpen(false)} className="line-clamp-2 text-[13.5px] font-semibold leading-snug hover:text-primary">{nameOf(it.productId, it.productName)}</Link>
                    {it.packLabel && <p className="mt-0.5 text-[11.5px] text-muted-foreground">{it.packLabel}</p>}
                    <div className="mt-2 flex items-center justify-between gap-2">
                      <div className="inline-flex items-center rounded-full border">
                        <button type="button" aria-label={L("إنقاص", "Decrease")} disabled={busy}
                          onClick={() => it.quantity > 1 ? update({ id: it.id, data: { sessionId, quantity: it.quantity - 1 } }, { onSuccess: refresh }) : remove({ id: it.id, data: { sessionId } }, { onSuccess: refresh })}
                          className="grid h-8 w-8 place-items-center rounded-full hover:bg-muted disabled:opacity-50">{it.quantity > 1 ? <Minus className="h-3.5 w-3.5" /> : <Trash2 className="h-3.5 w-3.5" />}</button>
                        <span className="fm-num w-7 text-center text-sm font-semibold" data-testid={`text-drawer-qty-${it.id}`}>{it.quantity}</span>
                        <button type="button" aria-label={L("زيادة", "Increase")} disabled={busy}
                          onClick={() => update({ id: it.id, data: { sessionId, quantity: it.quantity + 1 } }, { onSuccess: refresh })}
                          className="grid h-8 w-8 place-items-center rounded-full hover:bg-muted disabled:opacity-50"><Plus className="h-3.5 w-3.5" /></button>
                      </div>
                      <Price amount={it.subtotal} className="text-sm font-bold" />
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}

          {suggestions.length > 0 && (
            <section className="border-t bg-[hsl(var(--background))] px-5 py-4" aria-labelledby="drawer-suggest">
              <h3 id="drawer-suggest" className="text-[13px] font-semibold">{L("قد تحتاج أيضًا", "You may also need")}</h3>
              <ul className="mt-3 grid gap-2">
                {suggestions.map((p: Product) => (
                  <li key={p.id} className="flex items-center gap-3 rounded-xl border bg-white p-2">
                    <span className="fm-card-plate grid h-12 w-12 shrink-0 place-items-center overflow-hidden rounded-lg">
                      {p.imageUrl && <img src={p.imageUrl} alt="" className="h-full w-full object-contain p-1 mix-blend-multiply" loading="lazy" />}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="line-clamp-1 text-[12.5px] font-semibold">{name(p)}</span>
                      {p.priceWithVat != null && <span className="text-[11.5px] text-muted-foreground"><Price amount={p.priceWithVat} /> {L("شامل الضريبة", "incl. VAT")}</span>}
                    </span>
                    <button type="button" disabled={adding} data-testid={`button-drawer-add-${p.id}`}
                      onClick={() => add({ data: { sessionId, productId: p.id, quantity: 1 } }, { onSuccess: () => { setAdded(p.id); refresh(); } })}
                      className="inline-flex h-9 shrink-0 items-center gap-1 rounded-full border border-primary/30 px-3 text-[12.5px] font-semibold text-primary hover:bg-primary hover:text-primary-foreground disabled:opacity-50">
                      <Plus className="h-3.5 w-3.5" />{L("أضف", "Add")}
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>

        {items.length > 0 && (
          <div className="border-t bg-white px-5 py-4" style={{ paddingBottom: "calc(1rem + env(safe-area-inset-bottom))" }}>
            <div className="flex items-baseline justify-between">
              <span className="text-sm text-muted-foreground">{L("المجموع قبل الضريبة", "Subtotal before VAT")}</span>
              <Price amount={cart.data?.total ?? 0} className="font-display text-lg font-bold" />
            </div>
            <p className="mt-0.5 text-[11.5px] text-muted-foreground">{L("تظهر الضريبة والإجمالي النهائي في صفحة إتمام الطلب.", "VAT and the final total are shown at checkout.")}</p>
            <div className="mt-3 grid grid-cols-2 gap-2">
              <Link href="/cart" onClick={() => setOpen(false)} className="fm-btn fm-btn-outline h-12 text-sm" data-testid="link-drawer-cart">{L("عرض السلة", "View cart")}</Link>
              <Link href="/checkout" onClick={() => setOpen(false)} className="fm-btn fm-btn-primary h-12 text-sm" data-testid="link-drawer-checkout">{L("إتمام الطلب", "Checkout")}</Link>
            </div>
          </div>
        )}
      </SheetContent>
    </Sheet>
  );
}
