import { Link } from "wouter";
import { Package, ShoppingCart, Layers, Loader2 } from "lucide-react";
import { useAddToCart, getGetCartQueryKey, type Product } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { useI18n } from "@/lib/i18n";
import { useL } from "@/lib/l";
import { formatSAR } from "@/lib/format";
import { getSessionId } from "@/lib/session";
import { track } from "@/lib/analytics";
import { useToast } from "@/hooks/use-toast";
import { FavoriteButton } from "@/components/store/FavoriteButton";

export function Price({ amount, className = "" }: { amount: number; className?: string }) {
  return <bdi dir="ltr" className={`tabular-nums ${className}`}>{formatSAR(amount)}</bdi>;
}

export function getPrimaryImageUrl(product: Pick<Product, "media" | "imageUrl">): string | undefined {
  const images = (product.media ?? []).filter((m) => m.type === "image" && m.publication === "published");
  if (images.length) return (images.find((m) => m.primary) ?? images[0]).url;
  return product.imageUrl || undefined;
}

/** Purchase state derived only from server fields; never guesses a pack or stock level. */
export function purchaseState(p: Product) {
  const packs = p.variants ?? [];
  const hasPacks = packs.length > 0;
  const available = hasPacks ? packs.some((v) => v.available) : !!p.inStock;
  return { hasPacks, available, canQuickAdd: !hasPacks && available };
}

export type CardMode = { kind: "live" } | { kind: "preview"; onOpen: (id: number) => void };

export function ProductCard({ product, mode = { kind: "live" } }: { product: Product; mode?: CardMode }) {
  const { lang } = useI18n();
  const L = useL();
  const img = getPrimaryImageUrl(product);
  const name = (lang === "ar" ? product.nameAr : product.nameEn) || product.name;
  const { hasPacks, available, canQuickAdd } = purchaseState(product);
  const preview = mode.kind === "preview";
  const withVat = product.priceWithVat;

  const qc = useQueryClient();
  const { toast } = useToast();
  const sessionId = getSessionId();
  const { mutate, isPending } = useAddToCart();
  const quickAdd = () => {
    mutate({ data: { sessionId, productId: product.id, quantity: 1 } }, {
      onSuccess: () => {
        track("cart_add", { productId: product.id });
        qc.invalidateQueries({ queryKey: getGetCartQueryKey({ sessionId }) });
        toast({ title: L("تمت الإضافة إلى السلة", "Added to cart"), description: name });
      },
      onError: () => toast({ title: L("تعذرت الإضافة", "Could not add"), description: L("حاول مرة أخرى.", "Please try again."), variant: "destructive" }),
    });
  };

  const href = `/products/${product.id}`;
  const Title = (
    <h3 className="line-clamp-2 min-h-[2.6em] text-[13px] font-semibold leading-[1.3] sm:text-sm">{name}</h3>
  );
  const Media = (
    <div className="relative aspect-square overflow-hidden rounded-xl bg-[hsl(100_18%_95%)]">
      {img ? (
        <img src={img} alt={name} loading="lazy" className="h-full w-full object-contain p-3 mix-blend-multiply transition-transform duration-500 group-hover:scale-[1.04] sm:p-4" />
      ) : (
        <div className="grid h-full place-items-center text-muted-foreground/40" role="img" aria-label={L("لا توجد صورة", "No image")}><Package className="h-10 w-10" /></div>
      )}
      {!available && (
        <span className="absolute bottom-2 start-2 rounded-full border bg-white/95 px-2 py-0.5 text-[10px] font-medium text-muted-foreground">{L("غير متاح حاليًا", "Unavailable")}</span>
      )}
    </div>
  );

  const action = (() => {
    const base = "grid h-10 w-10 shrink-0 place-items-center rounded-xl transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed";
    if (preview) {
      return <button type="button" disabled className={`${base} bg-muted text-muted-foreground`} aria-label={L("الشراء معطل في المعاينة", "Purchase disabled in preview")} data-testid={`button-card-cart-disabled-${product.id}`}><ShoppingCart className="h-[18px] w-[18px]" /></button>;
    }
    if (hasPacks) {
      return <Link href={href} className={`${base} bg-secondary text-primary hover:bg-accent`} aria-label={L(`اختر العبوة: ${name}`, `Choose pack: ${name}`)} data-testid={`link-card-choose-${product.id}`}><Layers className="h-[18px] w-[18px]" /></Link>;
    }
    return (
      <button type="button" onClick={quickAdd} disabled={!canQuickAdd || isPending}
        className={`${base} ${canQuickAdd ? "bg-primary text-primary-foreground hover:bg-primary/90" : "bg-muted text-muted-foreground"}`}
        aria-label={canQuickAdd ? L(`أضف إلى السلة: ${name}`, `Add to cart: ${name}`) : L("غير متاح للإضافة", "Not available to add")}
        data-testid={`button-card-cart-${product.id}`}>
        {isPending ? <Loader2 className="h-[18px] w-[18px] animate-spin" /> : <ShoppingCart className="h-[18px] w-[18px]" />}
      </button>
    );
  })();

  return (
    <article className="group relative flex h-full flex-col rounded-2xl border border-border/80 bg-white p-2 shadow-[0_1px_2px_hsl(110_30%_12%/0.05)] transition-shadow hover:shadow-md" data-testid={`card-product-${product.id}`}>
      {preview ? (
        <button type="button" onClick={() => mode.onOpen(product.id)} className="flex flex-1 flex-col text-start focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-xl" aria-label={L(`معاينة: ${name}`, `Preview: ${name}`)}>
          {Media}
          <div className="px-1.5 pt-2.5">{Title}</div>
        </button>
      ) : (
        <Link href={href} className="flex flex-1 flex-col rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
          {Media}
          <div className="px-1.5 pt-2.5">{Title}</div>
        </Link>
      )}
      <div className="absolute top-3.5 start-3.5">
        <FavoriteButton productId={product.id} name={name} disabled={preview} />
      </div>
      <div className="mt-2 flex items-end justify-between gap-2 px-1.5 pb-0.5">
        <div className="min-w-0">
          {hasPacks && <span className="block text-[10px] text-muted-foreground">{L("يبدأ من", "From")}</span>}
          {product.price > 0 || !hasPacks ? (
            <Price amount={product.price} className="block font-display text-[15px] font-bold text-primary" />
          ) : (
            <span className="block text-xs text-muted-foreground">{L("السعر عند اختيار العبوة", "Price on pack")}</span>
          )}
          {withVat != null && withVat !== product.price && (
            <span className="mt-0.5 block text-[10px] leading-tight text-muted-foreground" data-testid={`text-card-vat-${product.id}`}>
              {L("شامل الضريبة", "Incl. VAT")} <Price amount={withVat} />
            </span>
          )}
        </div>
        {action}
      </div>
    </article>
  );
}
