import { Link } from "wouter";
import { useGetCart, getGetCartQueryKey, useUpdateCartItem, useRemoveCartItem } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { Skeleton } from "@/components/ui/skeleton";
import { formatSAR } from "@/lib/format";
import { getSessionId } from "@/lib/session";
import { useCheckoutQuote } from "@/lib/quote";
import { TotalsSummary } from "@/components/TotalsSummary";
import { useI18n } from "@/lib/i18n";
import { Minus, Plus, Trash2, ShoppingBag, ArrowRight, ArrowLeft, ReceiptText } from "lucide-react";
import { CheckoutSteps } from "@/components/store/kit";

export default function Cart() {
  
  const sessionId = getSessionId();
  const queryClient = useQueryClient();
  const { lang, dir, t } = useI18n();

  const { data: cart, isLoading } = useGetCart({ sessionId }, { 
    query: { enabled: !!sessionId, queryKey: getGetCartQueryKey({ sessionId }) } 
  });

  // Server-authoritative totals; refetched whenever the cart lines or quantities change.
  const quote = useCheckoutQuote(sessionId, [], cart?.items.map((i) => `${i.id}:${i.quantity}`).join(",") ?? "");

  const { mutate: updateItem, isPending: isUpdating } = useUpdateCartItem();
  const { mutate: removeItem, isPending: isRemoving } = useRemoveCartItem();

  const isBusy = isUpdating || isRemoving;

  const handleUpdateQuantity = (itemId: number, newQuantity: number) => {
    if (newQuantity < 1) return;
    updateItem({ id: itemId, data: { sessionId, quantity: newQuantity } }, {
      onSuccess: () => queryClient.invalidateQueries({ queryKey: getGetCartQueryKey({ sessionId }) })
    });
  };

  const handleRemove = (itemId: number) => {
    removeItem({ id: itemId, data: { sessionId } }, {
      onSuccess: () => queryClient.invalidateQueries({ queryKey: getGetCartQueryKey({ sessionId }) })
    });
  };

  if (isLoading) {
    return (
      <div className="fm-container max-w-6xl py-6 md:py-10">
        <h1 className="mb-6 font-display text-2xl font-bold md:text-4xl">{t('cart.title')}</h1>
        <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
          <div className="space-y-3"><Skeleton className="h-28 w-full rounded-2xl" /><Skeleton className="h-28 w-full rounded-2xl" /></div>
          <Skeleton className="h-64 w-full rounded-2xl" />
        </div>
      </div>
    );
  }

  const isEmpty = !cart || cart.items.length === 0;

  if (isEmpty) {
    return (
      <div className="mx-auto max-w-md px-4 py-16 text-center md:py-24" data-testid="status-cart-empty">
        <div className="mx-auto mb-6 grid h-20 w-20 place-items-center rounded-full border bg-white text-primary">
          <ShoppingBag className="h-9 w-9" />
        </div>
        <h1 className="mb-2 font-display text-2xl font-bold">{t('cart.empty')}</h1>
        <p className="mb-8 text-muted-foreground">
          {lang === 'ar' ? 'لم تقم بإضافة أي منتجات إلى سلتك بعد.' : "Looks like you haven't added any products to your cart yet."}
        </p>
        <Link href="/shop" className="fm-btn fm-btn-primary h-12 w-full px-8 sm:w-auto">
          {lang === 'ar' ? 'تصفح المنتجات' : 'Browse Products'}
        </Link>
      </div>
    );
  }

  const ArrowIcon = dir === 'rtl' ? ArrowLeft : ArrowRight;
  const qtyBtn = "grid h-11 w-11 place-items-center text-muted-foreground hover:text-foreground disabled:opacity-40";

  return (
    <div className="fm-container max-w-6xl pb-28 pt-4 md:py-10 lg:pb-10">
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3 md:mb-8">
        <h1 className="font-display text-2xl font-bold md:text-4xl">{t('cart.title')} <span className="fm-num text-base font-medium text-muted-foreground">({cart.itemCount})</span></h1>
        <CheckoutSteps current={1} labels={lang === 'ar' ? ['السلة', 'بيانات الطلب', 'التأكيد'] : ['Cart', 'Details', 'Confirmation']} />
      </div>

      <div className="grid gap-6 lg:grid-cols-[1fr_360px] lg:gap-10">
        <ul className="divide-y overflow-hidden rounded-2xl border bg-white">
          {cart.items.map((item) => (
            <li key={item.id} className="flex gap-3 p-3 sm:gap-5 sm:p-5" data-testid={`row-cart-${item.id}`}>
              <Link href={`/products/${item.productId}`} className="grid h-20 w-20 shrink-0 place-items-center overflow-hidden rounded-xl border bg-white sm:h-24 sm:w-24" tabIndex={-1} aria-hidden="true">
                {item.productImageUrl ? (
                  <img src={item.productImageUrl} alt="" className="h-full w-full object-contain p-2 mix-blend-multiply" />
                ) : (
                  <PackagePlaceholder />
                )}
              </Link>
              <div className="flex min-w-0 flex-1 flex-col">
                <div className="flex items-start justify-between gap-2">
                  <Link href={`/products/${item.productId}`} className="line-clamp-2 text-sm font-semibold hover:text-primary sm:text-base">{item.productName}</Link>
                  <button
                    className="-me-2 -mt-2 grid h-11 w-11 shrink-0 place-items-center rounded-full text-muted-foreground hover:bg-destructive/10 hover:text-destructive disabled:opacity-50"
                    onClick={() => handleRemove(item.id)}
                    disabled={isBusy}
                    aria-label={`${t('common.delete')}: ${item.productName}`}
                    data-testid={`button-remove-${item.id}`}
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
                {item.productSku && <div className="fm-num text-[11px] text-muted-foreground" dir="ltr" style={{ textAlign: "start" }}>{item.productSku}</div>}
                <div className="mt-auto flex flex-wrap items-end justify-between gap-2 pt-2">
                  <div><div className="font-display font-bold"><bdi dir="ltr">{formatSAR(item.price)}</bdi></div><div className="text-[11px] text-muted-foreground">{lang === "ar" ? "سعر الوحدة" : "Unit price"}</div></div>
                  <div className="flex items-center rounded-[10px] border" role="group" aria-label={lang === 'ar' ? 'الكمية' : 'Quantity'}>
                    <button className={qtyBtn} onClick={() => handleUpdateQuantity(item.id, item.quantity - 1)} disabled={item.quantity <= 1 || isBusy} aria-label={lang === 'ar' ? 'إنقاص الكمية' : 'Decrease quantity'}>
                      <Minus className="h-4 w-4" />
                    </button>
                    <span className="fm-num w-8 text-center text-sm font-semibold">{item.quantity}</span>
                    <button className={qtyBtn} onClick={() => handleUpdateQuantity(item.id, item.quantity + 1)} disabled={isBusy} aria-label={lang === 'ar' ? 'زيادة الكمية' : 'Increase quantity'}>
                      <Plus className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              </div>
            </li>
          ))}
        </ul>

        <aside className="h-fit rounded-2xl border bg-white p-5 lg:sticky lg:top-28">
          <h2 className="mb-4 flex items-center gap-2 font-display text-lg font-bold"><ReceiptText className="h-5 w-5 text-primary" />{lang === 'ar' ? 'ملخص الطلب' : 'Order Summary'}</h2>
          <div className="mb-5">
            {quote.data ? <TotalsSummary quote={quote.data} itemCount={cart.itemCount} /> : quote.isError
              ? <p role="alert" className="text-sm text-destructive">{lang === 'ar' ? 'تعذر حساب الإجمالي.' : 'Could not calculate totals.'}</p>
              : <Skeleton className="h-32" />}
          </div>
          <Link href="/checkout" className="fm-btn fm-btn-primary h-12 w-full text-base" data-testid="link-checkout">
            {t('cart.checkout')} <ArrowIcon className="h-5 w-5" />
          </Link>
          <Link href="/shop" className="mt-2 flex h-11 w-full items-center justify-center rounded-[10px] text-sm font-medium text-primary hover:bg-secondary">
            {lang === 'ar' ? 'متابعة التسوق' : 'Continue shopping'}
          </Link>
        </aside>
      </div>

      {/* Phones/tablets: total + checkout always in reach, above the bottom navigation. */}
      <div className="fixed inset-x-0 z-40 border-t bg-white/95 px-4 py-2.5 backdrop-blur-md lg:hidden" style={{ bottom: "calc(4rem + env(safe-area-inset-bottom))" }}>
        <div className="mx-auto flex max-w-3xl items-center gap-3">
          <div className="min-w-0 flex-1">
            <span className="block text-[11px] text-muted-foreground">{lang === 'ar' ? 'الإجمالي شامل الضريبة' : 'Total incl. VAT'}</span>
            {quote.data ? <bdi dir="ltr" className="block font-display text-lg font-bold text-primary tabular-nums">{formatSAR(quote.data.total)}</bdi> : <Skeleton className="h-6 w-24" />}
          </div>
          <Link href="/checkout" className="fm-btn fm-btn-primary h-12 shrink-0 px-6" data-testid="link-checkout-mobile">{t('cart.checkout')} <ArrowIcon className="h-4 w-4" /></Link>
        </div>
      </div>
    </div>
  );
}

function PackagePlaceholder() {
  return (
    <div className="text-muted-foreground/30">
      <svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m7.5 4.27 9 5.15"/><path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z"/><path d="m3.3 7 8.7 5 8.7-5"/><path d="M12 22V12"/></svg>
    </div>
  );
}