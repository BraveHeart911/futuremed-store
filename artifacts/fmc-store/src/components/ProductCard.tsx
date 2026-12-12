import { Link } from "wouter";
import { Package, ShoppingCart, Layers, Loader2 } from "lucide-react";
import { getCategoryDisplay } from "@/lib/categories";
import { useAddToCart, getGetCartQueryKey, type Product } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { useI18n } from "@/lib/i18n";
import { useL } from "@/lib/l";
import { formatSAR } from "@/lib/format";
import { getSessionId } from "@/lib/session";
import { track } from "@/lib/analytics";
import { useToast } from "@/hooks/use-toast";
import { announceCartAdd } from "@/components/store/CartDrawer";
import { FavoriteButton } from "@/components/store/FavoriteButton";
import { useDraftPreview } from "@/lib/draft-preview";

export function Price({ amount, className = "" }: { amount: number; className?: string }) {
  return <bdi dir="ltr" className={`tabular-nums ${className}`}>{formatSAR(amount)}</bdi>;
}

export function getPrimaryImageUrl(product: Pick<Product, "media" | "imageUrl">, preview = false): string | undefined {
  const images = (product.media ?? []).filter((m) => m.type === "image" && (preview || m.publication === "published"));
  if (images.length) return (images.find((m) => m.primary) ?? images[0]).url;
  return product.imageUrl || undefined;
}

/** Purchase state derived only from server fields; never guesses a pack or stock level. */
export function purchaseState(p: Product) {
  const packs = p.variants ?? [];
  const hasPacks = packs.length > 0;
  const stockKnown = p.inStock === true && p.stockQty != null && p.stockQty > 0;
  const available = stockKnown && (!hasPacks || packs.some((v) => v.available));
  return { hasPacks, available, canQuickAdd: !hasPacks && available && p.purchasable === true };
}

/** One-line tax note from server fields only; the client never computes tax. */
export function useTaxNote() {
  const L = useL();
  return (treatment: string | null | undefined, vatRate: number | null | undefined) => {
    if (treatment === "inclusive") return vatRate != null ? L(`شامل ضريبة ${vatRate}%`, `Incl. ${vatRate}% VAT`) : L("شامل الضريبة", "Incl. VAT");
    if (treatment === "exclusive") return vatRate != null ? L(`غير شامل الضريبة · ${vatRate}%`, `Excl. VAT · ${vatRate}%`) : L("غير شامل الضريبة", "Excl. VAT");
    return L("الضريبة تُحدد عند الطلب", "VAT confirmed at checkout");
  };
}

export type CardMode = { kind: "live" } | { kind: "preview"; onOpen: (id: number) => void };

export function ProductCard({ product, mode = { kind: "live" } }: { product: Product; mode?: CardMode }) {
  const protectedPreview=useDraftPreview();
  const { lang } = useI18n();
  const L = useL();
  const taxNote = useTaxNote();
  const img = getPrimaryImageUrl(product,protectedPreview);
  const name = (lang === "ar" ? product.nameAr : product.nameEn) || product.name;
  const cat = getCategoryDisplay(product.categoryName);
  const { hasPacks, available, canQuickAdd } = purchaseState(product);
  const preview = mode.kind === "preview" || protectedPreview;
  const withVat = product.priceWithVat;
  const packCount = (product.variants ?? []).length;
  // Badges use server fields only: a real compare-at price above the price, and a known low stock level.
  const discount = !hasPacks && product.price != null && product.compareAtPrice != null && product.compareAtPrice > product.price
    ? Math.round((1 - product.price / product.compareAtPrice) * 100) : 0;
  const lowStock = available && product.stockQty != null && product.stockQty > 0 && product.stockQty <= 5;

  const qc = useQueryClient();
  const { toast } = useToast();
  const sessionId = getSessionId();
  const { mutate, isPending } = useAddToCart();
  const quickAdd = () => {
    if(preview)return;
    mutate({ data: { sessionId, productId: product.id, quantity: 1 } }, {
      onSuccess: () => {
        track("cart_add", { productId: product.id });
        qc.invalidateQueries({ queryKey: getGetCartQueryKey({ sessionId }) });
        announceCartAdd(product.id);
      },
      onError: () => toast({ title: L("تعذرت الإضافة", "Could not add"), description: L("حاول مرة أخرى.", "Please try again."), variant: "destructive" }),
    });
  };

  const href = `/products/${product.id}`;
  const packLabels = (product.variants ?? []).map((v) => (lang === "ar" ? v.packLabel.replace(/^Set of (\d+)$/, "مجموعة من $1") : v.packLabel));
  const compat = (product.compatibleDevices ?? []).map((d) => (lang === "ar" ? `${d.manufacturerAr} ${d.modelAr}` : `${d.manufacturerEn} ${d.modelEn}`));
  const Body = (
    <>
      <div className="fm-card-plate relative aspect-[5/4] overflow-hidden">
        {img ? (
          <img src={img} alt={name} loading="lazy" className="h-full w-full object-contain p-[5%] mix-blend-multiply transition-transform duration-700 ease-out group-hover:scale-[1.06]" />
        ) : (
          <div className="grid h-full place-items-center text-muted-foreground/40" role="img" aria-label={L("لا توجد صورة", "No image")}><Package className="h-10 w-10" /></div>
        )}
        {(discount > 0 || lowStock) && (
          <span className="absolute top-2 start-2 flex flex-col items-start gap-1 sm:top-2.5 sm:start-2.5">
            {discount > 0 && <span dir="ltr" className="fm-num rounded-full bg-[hsl(var(--signal))] px-2 py-0.5 text-[10.5px] font-semibold text-white shadow-sm" data-testid={`badge-card-discount-${product.id}`}>−{discount}%</span>}
            {lowStock && <span className="rounded-full bg-white/95 px-2 py-0.5 text-[10.5px] font-semibold text-[hsl(32_70%_32%)] shadow-sm ring-1 ring-[hsl(38_72%_46%/.35)]" data-testid={`badge-card-low-${product.id}`}>{L(`آخر ${product.stockQty} قطع`, `Only ${product.stockQty} left`)}</span>}
          </span>
        )}
        {!available && (
          <span className="absolute bottom-2 start-2 rounded-md bg-white/95 px-1.5 py-0.5 text-[10.5px] font-medium text-muted-foreground shadow-sm ring-1 ring-border">{product.stockQty == null || product.inStock == null ? L("المخزون أو التوفر غير معروف", "Stock / availability unknown") : L("غير متاح حاليًا", "Unavailable")}</span>
        )}
      </div>
      <div className="flex flex-1 flex-col border-t border-border/60 px-3 pt-2.5 sm:px-3.5">
        <p className="truncate text-[11px] font-medium text-primary/85">{lang === "ar" ? cat.nameAr : cat.nameEn}</p>
        <h3 className="mt-0.5 line-clamp-2 text-[13.5px] font-semibold leading-[1.35] sm:text-[14.5px]">{name}</h3>
        {hasPacks && packCount > 0 && (
          <p className="mt-1.5 flex min-w-0 items-center gap-1 text-[11.5px] text-muted-foreground"><Layers className="h-3.5 w-3.5 shrink-0 text-primary" /><span className="truncate">{packLabels.join(lang === "ar" ? "، " : " · ")}</span></p>
        )}
        {compat.length > 0 && (
          <p className="mt-1 truncate text-[11.5px] text-muted-foreground" data-testid={`text-card-compat-${product.id}`}><span className="font-medium text-foreground/80">{L("متوافق مع", "Fits")}</span> <bdi>{compat.slice(0, 2).join("، ")}{compat.length > 2 ? "…" : ""}</bdi></p>
        )}
      </div>
    </>
  );

  const action = (() => {
    const base = "grid h-10 w-10 shrink-0 place-items-center rounded-[10px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed";
    if (preview) {
      return <button type="button" disabled className={`${base} bg-muted text-muted-foreground`} aria-label={L("الشراء معطل في المعاينة", "Purchase disabled in preview")} data-testid={`button-card-cart-disabled-${product.id}`}><ShoppingCart className="h-[18px] w-[18px]" /></button>;
    }
    if (hasPacks) {
      return <Link href={href} className={`${base} border border-primary/30 text-primary hover:bg-primary hover:text-primary-foreground`} aria-label={L(`اختر العبوة: ${name}`, `Choose pack: ${name}`)} data-testid={`link-card-choose-${product.id}`}><Layers className="h-[18px] w-[18px]" /></Link>;
    }
    return (
      <button type="button" onClick={quickAdd} disabled={!canQuickAdd || isPending}
        className={`${base} ${canQuickAdd ? "bg-primary text-primary-foreground hover:bg-[hsl(108_25%_26%)]" : "bg-muted text-muted-foreground"}`}
        aria-label={canQuickAdd ? L(`أضف إلى السلة: ${name}`, `Add to cart: ${name}`) : L("غير متاح للإضافة", "Not available to add")}
        data-testid={`button-card-cart-${product.id}`}>
        {isPending ? <Loader2 className="h-[18px] w-[18px] animate-spin" /> : <ShoppingCart className="h-[18px] w-[18px]" />}
      </button>
    );
  })();

  return (
    <article className="group relative flex h-full flex-col overflow-hidden rounded-2xl border border-border/80 bg-white transition-[box-shadow,border-color,transform] duration-300 hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-[var(--shadow-lg)]" data-testid={`card-product-${product.id}`}>
      {mode.kind === "preview" ? (
        <button type="button" onClick={() => mode.onOpen(product.id)} className="flex flex-1 flex-col text-start focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring" aria-label={L(`معاينة: ${name}`, `Preview: ${name}`)}>
          {Body}
        </button>
      ) : (
        <Link href={href} className="flex flex-1 flex-col focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring">
          {Body}
        </Link>
      )}
      <div className="absolute top-1.5 end-1.5 sm:top-2 sm:end-2">
        <FavoriteButton productId={product.id} name={name} disabled={mode.kind === "preview"} />
      </div>
      <div className="flex items-end justify-between gap-2 px-3 pb-3 pt-2.5 sm:px-3.5">
        <div className="min-w-0">
          {hasPacks && <span className="block text-[10.5px] text-muted-foreground">{L("يبدأ من", "From")}</span>}
          {product.price != null ? (
            <span className="flex flex-wrap items-baseline gap-x-1.5">
              <Price amount={product.price} className="block font-display text-base font-bold text-foreground sm:text-[17px]" />
              {discount > 0 && <span className="fm-strike text-[11.5px] text-muted-foreground"><Price amount={product.compareAtPrice!} /></span>}
            </span>
          ) : (
            <span className="block text-xs text-muted-foreground">{hasPacks ? L("السعر عند اختيار العبوة", "Price on pack") : L("السعر غير معروف", "Price unknown")}</span>
          )}
          {!hasPacks && (
            <span className="mt-0.5 block text-[10.5px] leading-tight text-muted-foreground" data-testid={`text-card-vat-${product.id}`}>
              {withVat != null && withVat !== product.price
                ? <>{L("شامل الضريبة", "Incl. VAT")} <Price amount={withVat} /></>
                : taxNote(product.priceTaxInclusion, product.vatRate)}
            </span>
          )}
          {hasPacks && <span className="mt-0.5 block truncate text-[10.5px] text-muted-foreground">{taxNote(product.priceTaxInclusion, null)}</span>}
        </div>
        {action}
      </div>
    </article>
  );
}
