import { Fragment, lazy, Suspense, useEffect, useState } from "react";
import { track } from "@/lib/analytics";
import { ProductGallery, galleryImages } from "@/components/ProductGallery";

// Lazy: the 3D viewer bundle is only downloaded when a product actually has a published GLB model.
const ModelViewer = lazy(() => import("@/components/ModelViewer").then((m) => ({ default: m.ModelViewer })));
import { useParams, Link, useLocation } from "wouter";
import { PackSelector } from "@/components/PackSelector";
import { useGetProduct, getGetProductQueryKey, useAddToCart, getGetCartQueryKey } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { Skeleton } from "@/components/ui/skeleton";
import { getSessionId } from "@/lib/session";
import { useToast } from "@/hooks/use-toast";
import { ShoppingCart, Check, ChevronLeft, ChevronRight, Minus, Plus, Loader2, PackageX } from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { useL } from "@/lib/l";
import { getCategoryDisplay } from "@/lib/categories";
import { Price } from "@/components/ProductCard";
import { FavoriteButton } from "@/components/store/FavoriteButton";
import { MaintenancePanel } from "@/components/store/MaintenancePanel";

export default function ProductDetail() {
  const { id } = useParams();
  const productId = parseInt(id || "0");
  const [, setLocation] = useLocation();
  const { t, dir, lang } = useI18n();
  const L = useL();

  useEffect(() => { if (productId) track("product_view", { productId }); }, [productId]);
  const { data: product, isLoading, isError } = useGetProduct(productId, {
    query: { enabled: !!productId, queryKey: getGetProductQueryKey(productId) }
  });

  const { mutate: addToCart, isPending: isAdding } = useAddToCart();
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const sessionId = getSessionId();

  const [quantity, setQuantity] = useState(1);
  const [variantId, setVariantId] = useState<number | null>(null);
  useEffect(() => { setQuantity(1); setVariantId(null); }, [productId]);

  if (isError) {
    return (
      <div className="mx-auto flex max-w-md flex-col items-center px-4 py-16 text-center" data-testid="status-product-missing">
        <span className="mb-4 grid h-14 w-14 place-items-center rounded-full bg-secondary text-primary"><PackageX className="h-6 w-6" /></span>
        <h1 className="font-display text-xl font-bold">{L("المنتج غير متاح", "Product not available")}</h1>
        <p className="mt-2 text-sm text-muted-foreground">{L("هذا المنتج غير منشور أو أُزيل من المتجر.", "This product is not published or has been removed from the store.")}</p>
        <Link href="/shop" className="mt-6 inline-flex h-11 items-center rounded-full bg-primary px-6 text-sm font-semibold text-primary-foreground">{L("العودة إلى المتجر", "Back to the shop")}</Link>
      </div>
    );
  }

  const name = product ? (lang === "ar" ? product.nameAr : product.nameEn) || product.name : "";
  const packs = product?.variants ?? [];
  const hasPacks = packs.length > 0;
  const selectedPack = packs.find((v) => v.id === variantId) ?? null;
  const needsPack = hasPacks && selectedPack == null;
  const available = hasPacks ? (selectedPack ? selectedPack.available : packs.some((v) => v.available)) : !!product?.inStock;
  // Display only, from server fields. The server re-prices every cart line; the client never calculates tax.
  const unitPrice = selectedPack?.price ?? product?.price ?? 0;
  const unitWithVat = hasPacks ? (selectedPack ? selectedPack.priceWithVat ?? null : null) : product?.priceWithVat ?? null;
  const unitVatRate = hasPacks ? selectedPack?.vatRate ?? null : product?.vatRate ?? null;
  const inclusiveBase = !hasPacks && product?.priceTaxInclusion === "inclusive";
  const canBuy = !!product && available && !needsPack && !isAdding;

  const handleAddToCart = (directPurchase = false) => {
    if (!product || !canBuy) return;
    addToCart({ data: { sessionId, productId: product.id, variantId, quantity } }, {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: getGetCartQueryKey({ sessionId }) });
        track("cart_add", { productId: product.id });
        if (directPurchase) setLocation("/checkout");
        else toast({ title: L("تمت الإضافة إلى السلة", "Added to cart"), description: name });
      },
      onError: () => toast({ title: t("common.error"), description: L("تعذرت إضافة المنتج. حاول مرة أخرى.", "Could not add the item. Please try again."), variant: "destructive" }),
    });
  };

  const Crumb = dir === "rtl" ? ChevronLeft : ChevronRight;
  const cat = product ? getCategoryDisplay(product.categoryName) : null;
  const specs = product ? [
    product.productManufacturer ? { k: L("الشركة المصنّعة", "Manufacturer"), v: product.productManufacturer, ltr: true } : null,
    product.partNumber ? { k: L("رقم القطعة", "Part number"), v: product.partNumber, ltr: true, mono: true } : null,
    product.sku ? { k: "SKU", v: product.sku, ltr: true, mono: true } : null,
  ].filter(Boolean) as { k: string; v: string; ltr?: boolean; mono?: boolean }[] : [];
  const compat = product?.compatibleDevices ?? [];

  return (
    <div className="mx-auto max-w-6xl px-4 pb-28 pt-4 sm:px-6 md:pb-12 md:pt-8">
      <nav aria-label={L("مسار التنقل", "Breadcrumb")} className="mb-4 text-sm text-muted-foreground md:mb-6">
        <ol className="flex min-w-0 flex-wrap items-center gap-1">
          <li><Link href="/shop" className="hover:text-primary">{L("المتجر", "Shop")}</Link></li>
          {product && cat && <>
            <li aria-hidden="true"><Crumb className="h-3.5 w-3.5" /></li>
            <li><Link href={`/shop?categoryId=${product.categoryId}`} className="hover:text-primary">{lang === "ar" ? cat.nameAr : cat.nameEn}</Link></li>
          </>}
        </ol>
      </nav>

      <div className="grid gap-6 md:grid-cols-2 md:gap-10 lg:gap-14">
        <div className="min-w-0">
          {isLoading ? <Skeleton className="aspect-square w-full rounded-3xl" /> : product ? <ProductGallery product={product} name={name} /> : null}
          {product && (() => {
            const model = (product.media ?? []).find((m) => m.type === "model" && m.publication === "published");
            if (!model) return null;
            return (
              <section className="mt-4" aria-label={L("عرض ثلاثي الأبعاد", "3D view")} data-testid="section-product-3d">
                <h2 className="mb-2 text-sm font-semibold">{L("عرض ثلاثي الأبعاد", "3D view")}</h2>
                <Suspense fallback={<Skeleton className="aspect-square w-full rounded-2xl" />}>
                  <ModelViewer src={model.url} alt={model.alt || name} fallback={galleryImages(product, name)[0]?.url ?? null} className="aspect-square w-full border" />
                </Suspense>
              </section>
            );
          })()}
        </div>

        <div className="flex min-w-0 flex-col gap-5">
          {isLoading ? (
            <div className="space-y-4"><Skeleton className="h-9 w-3/4" /><Skeleton className="h-6 w-40" /><Skeleton className="h-24 w-full" /><Skeleton className="h-12 w-full" /></div>
          ) : product ? (
            <>
              <div>
                <div className="flex items-start justify-between gap-3">
                  <h1 className="min-w-0 break-words font-display text-2xl font-bold leading-snug md:text-[2rem]">{name}</h1>
                  <FavoriteButton productId={product.id} name={name} size="md" />
                </div>
                <p className="mt-2 inline-flex items-center gap-1.5 text-sm">
                  {available ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-accent px-2.5 py-0.5 text-xs font-semibold text-accent-foreground" data-testid="status-available"><Check className="h-3 w-3" />{L("متاح للطلب", "Available to order")}</span>
                  ) : (
                    <span className="rounded-full bg-muted px-2.5 py-0.5 text-xs font-semibold text-muted-foreground" data-testid="status-unavailable">{L("غير متاح حاليًا", "Currently unavailable")}</span>
                  )}
                </p>
              </div>

              {/* Price: the VAT-inclusive amount is the headline whenever the server can compute it. */}
              <div className="rounded-2xl border bg-white p-4" data-testid="panel-price">
                {needsPack ? (
                  <div>
                    <p className="text-xs text-muted-foreground">{L("يبدأ من", "From")}</p>
                    <Price amount={product.price} className="font-display text-2xl font-bold text-primary" />
                    <p className="mt-1 text-xs text-muted-foreground">{L("اختر العبوة لعرض السعر النهائي شامل الضريبة.", "Choose a pack to see the final VAT-inclusive price.")}</p>
                  </div>
                ) : unitWithVat != null ? (
                  <div>
                    <p className="text-xs font-medium text-muted-foreground">{L("السعر شامل ضريبة القيمة المضافة", "Price including VAT")}</p>
                    <Price amount={unitWithVat * quantity} className="font-display text-3xl font-bold text-primary" />
                    <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground" data-testid="text-vat-disclosure">
                      {inclusiveBase || unitWithVat === unitPrice
                        ? L(`السعر يشمل ضريبة القيمة المضافة${unitVatRate != null ? ` (${unitVatRate}%)` : ""}.`, `Price includes VAT${unitVatRate != null ? ` (${unitVatRate}%)` : ""}.`)
                        : <>{L("السعر قبل الضريبة", "Price before VAT")} <Price amount={unitPrice * quantity} /> · {L(`ضريبة القيمة المضافة ${unitVatRate}%`, `VAT ${unitVatRate}%`)}</>}
                      {quantity > 1 && <> · {L(`لـ ${quantity} قطع`, `for ${quantity} units`)}</>}
                    </p>
                  </div>
                ) : (
                  <div>
                    <Price amount={unitPrice * quantity} className="font-display text-3xl font-bold text-primary" />
                    <p className="mt-1.5 text-xs text-muted-foreground" data-testid="text-vat-disclosure">{L("تُحتسب ضريبة القيمة المضافة عند إتمام الطلب.", "VAT is calculated at checkout.")}</p>
                  </div>
                )}
                {!hasPacks && product.compareAtPrice != null && product.compareAtPrice > product.price && (
                  <p className="mt-1 text-sm text-muted-foreground line-through"><Price amount={product.compareAtPrice * quantity} /></p>
                )}
              </div>

              {hasPacks && <PackSelector packs={packs} value={variantId} onChange={setVariantId} lang={lang} />}

              <div className="flex items-center gap-3">
                <span className="text-sm font-medium" id="qty-label">{t("product.quantity")}</span>
                <div className="flex items-center rounded-xl border bg-white" role="group" aria-labelledby="qty-label">
                  <button onClick={() => setQuantity(Math.max(1, quantity - 1))} disabled={quantity <= 1} aria-label={L("إنقاص الكمية", "Decrease quantity")} data-testid="button-qty-dec"
                    className="grid h-11 w-11 place-items-center text-muted-foreground hover:text-foreground disabled:opacity-40"><Minus className="h-4 w-4" /></button>
                  <output className="w-10 text-center font-semibold tabular-nums" aria-live="polite" data-testid="text-qty">{quantity}</output>
                  <button onClick={() => setQuantity(Math.min(99, quantity + 1))} disabled={quantity >= 99 || (!hasPacks && !!product.stockQty && quantity >= product.stockQty)} aria-label={L("زيادة الكمية", "Increase quantity")} data-testid="button-qty-inc"
                    className="grid h-11 w-11 place-items-center text-muted-foreground hover:text-foreground disabled:opacity-40"><Plus className="h-4 w-4" /></button>
                </div>
              </div>

              {/* Desktop actions */}
              <div className="hidden gap-3 md:flex">
                <button onClick={() => handleAddToCart(false)} disabled={!canBuy} data-testid="button-add-to-cart"
                  className="inline-flex h-12 flex-1 items-center justify-center gap-2 rounded-xl bg-primary text-[15px] font-semibold text-primary-foreground hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-50">
                  {isAdding ? <Loader2 className="h-5 w-5 animate-spin" /> : <ShoppingCart className="h-5 w-5" />}{needsPack ? L("اختر العبوة أولًا", "Choose a pack first") : t("product.add_to_cart")}
                </button>
                <button onClick={() => handleAddToCart(true)} disabled={!canBuy} data-testid="button-buy-now"
                  className="inline-flex h-12 flex-1 items-center justify-center rounded-xl border border-primary/40 text-[15px] font-semibold text-primary hover:bg-secondary disabled:cursor-not-allowed disabled:opacity-50">
                  {t("product.buy_now")}
                </button>
              </div>

              {(product.description || specs.length > 0 || compat.length > 0) && (
                <div className="divide-y rounded-2xl border bg-white">
                  {product.description && (
                    <section className="p-4" aria-labelledby="pd-desc">
                      <h2 id="pd-desc" className="mb-2 font-semibold">{t("product.description")}</h2>
                      <p className="whitespace-pre-line text-sm leading-7 text-muted-foreground">{product.description}</p>
                    </section>
                  )}
                  {specs.length > 0 && (
                    <section className="p-4" aria-labelledby="pd-specs">
                      <h2 id="pd-specs" className="mb-2 font-semibold">{L("المواصفات", "Specifications")}</h2>
                      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
                        {specs.map((s) => <Fragment key={s.k}><dt className="text-muted-foreground">{s.k}</dt><dd dir={s.ltr ? "ltr" : undefined} className={`min-w-0 break-all text-start ${s.mono ? "font-mono text-[13px]" : ""}`}>{s.v}</dd></Fragment>)}
                      </dl>
                    </section>
                  )}
                  {compat.length > 0 && (
                    <section className="p-4" aria-labelledby="pd-compat" data-testid="section-compatibility">
                      <h2 id="pd-compat" className="mb-2 font-semibold">{L("الأجهزة المتوافقة", "Compatible systems")}</h2>
                      <ul className="flex flex-wrap gap-2">
                        {compat.map((c) => <li key={c.manufacturerEn + c.modelEn} className="rounded-full bg-secondary px-3 py-1 text-xs font-medium">{lang === "ar" ? `${c.manufacturerAr} ${c.modelAr}` : `${c.manufacturerEn} ${c.modelEn}`}</li>)}
                      </ul>
                    </section>
                  )}
                </div>
              )}

              <MaintenancePanel />
            </>
          ) : null}
        </div>
      </div>

      {/* Mobile sticky purchase bar, above the bottom navigation */}
      {product && (
        <div className="fixed inset-x-0 z-40 border-t bg-white/95 px-4 py-2.5 backdrop-blur-md md:hidden" style={{ bottom: "calc(4rem + env(safe-area-inset-bottom))" }}>
          <div className="mx-auto flex max-w-6xl items-center gap-3">
            <div className="min-w-0 flex-1">
              {needsPack ? <span className="text-xs text-muted-foreground">{L("اختر العبوة", "Choose a pack")}</span>
                : <Price amount={(unitWithVat ?? unitPrice) * quantity} className="block font-display text-lg font-bold text-primary" />}
              {!needsPack && <span className="block text-[10px] text-muted-foreground">{unitWithVat != null ? L("شامل الضريبة", "Incl. VAT") : L("الضريبة عند الدفع", "VAT at checkout")}</span>}
            </div>
            <button onClick={() => handleAddToCart(false)} disabled={!canBuy} data-testid="button-add-to-cart-mobile"
              className="inline-flex h-12 shrink-0 items-center gap-2 rounded-xl bg-primary px-5 text-sm font-semibold text-primary-foreground disabled:opacity-50">
              {isAdding ? <Loader2 className="h-4 w-4 animate-spin" /> : <ShoppingCart className="h-4 w-4" />}{t("product.add_to_cart")}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
