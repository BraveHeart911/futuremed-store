import { lazy, Suspense, useEffect, useState } from "react";
import { track } from "@/lib/analytics";
import { ProductGallery, galleryImages } from "@/components/ProductGallery";

// Lazy: the 3D viewer bundle is only downloaded when a product actually has a published GLB model.
const ModelViewer = lazy(() => import("@/components/ModelViewer").then((m) => ({ default: m.ModelViewer })));
import { useParams, Link, useLocation } from "wouter";
import { PackSelector } from "@/components/PackSelector";
import { getGetProductQueryKey, useAddToCart, getGetCartQueryKey, getListProductsQueryKey } from "@workspace/api-client-react";
import { useCatalogProduct as useGetProduct, useCatalogProducts as useListProducts } from "@/lib/catalog-hooks";
import { useDraftPreview } from "@/lib/draft-preview";
import { useQueryClient } from "@tanstack/react-query";
import { Skeleton } from "@/components/ui/skeleton";
import { getSessionId } from "@/lib/session";
import { useToast } from "@/hooks/use-toast";
import { announceCartAdd } from "@/components/store/CartDrawer";
import { ShoppingCart, ChevronLeft, ChevronRight, Minus, Plus, Loader2, PackageX, Truck, ReceiptText, CreditCard, Box } from "lucide-react";
import { ProductCard } from "@/components/ProductCard";
import { StatusPill, Ticks } from "@/components/store/kit";
import { useI18n } from "@/lib/i18n";
import { useL } from "@/lib/l";
import { getCategoryDisplay } from "@/lib/categories";
import { Price, useTaxNote } from "@/components/ProductCard";
import { FavoriteButton } from "@/components/store/FavoriteButton";
import { MaintenancePanel } from "@/components/store/MaintenancePanel";
import { OrderTogether } from "@/components/store/OrderTogether";
import { RecentlyViewed } from "@/components/store/RecentlyViewed";
import { pushRecent } from "@/lib/recently-viewed";
import { PackagingInfo } from "@/components/PackagingInfo";

export default function ProductDetail() {
  const preview=useDraftPreview();
  const { id } = useParams();
  const productId = parseInt(id || "0");
  const [, setLocation] = useLocation();
  const { t, dir, lang } = useI18n();
  const L = useL();

  useEffect(() => { if (productId) track("product_view", { productId }); }, [productId]);
  useEffect(() => { if (productId && !preview) pushRecent(productId); }, [productId, preview]);
  const { data: product, isLoading, isError } = useGetProduct(productId, {
    query: { enabled: !!productId, queryKey: getGetProductQueryKey(productId) }
  });
  // Same-category published products only (the public list never returns Drafts).
  const relatedParams = { categoryId: product?.categoryId ?? 0, limit: 5 };
  const related = useListProducts(relatedParams, { query: { enabled: !!product?.categoryId, queryKey: getListProductsQueryKey(relatedParams) } });
  const taxNote = useTaxNote();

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
        <Link href="/shop" className="fm-btn fm-btn-primary mt-6">{L("العودة إلى المتجر", "Back to the shop")}</Link>
      </div>
    );
  }

  const name = product ? (lang === "ar" ? product.nameAr : product.nameEn) || product.name : "";
  const packs = product?.variants ?? [];
  const hasPacks = packs.length > 0;
  const selectedPack = packs.find((v) => v.id === variantId) ?? null;
  const needsPack = hasPacks && selectedPack == null;
  const stockUnknown = product?.inStock == null || product?.stockQty == null;
  const available = !stockUnknown && product?.inStock === true && (product.stockQty ?? 0) > 0
    && (!hasPacks || (selectedPack ? selectedPack.available : packs.some(v => v.available)));
  // Display only, from server fields. The server re-prices every cart line; the client never calculates tax.
  const knownUnitPrice = hasPacks ? selectedPack?.price : product?.price;
  const unitPrice = knownUnitPrice ?? 0; // Arithmetic only; unknown prices are never displayed or purchasable.
  const unitWithVat = hasPacks ? (selectedPack ? selectedPack.priceWithVat ?? null : null) : product?.priceWithVat ?? null;
  const unitVatRate = hasPacks ? selectedPack?.vatRate ?? null : product?.vatRate ?? null;
  const inclusiveBase = !hasPacks && product?.priceTaxInclusion === "inclusive";
  const canBuy = !preview && knownUnitPrice != null && knownUnitPrice > 0 && unitWithVat != null && product?.purchasable === true
    && available && !needsPack && !isAdding && quantity <= (product.stockQty ?? 0);

  const handleAddToCart = (directPurchase = false) => {
    if (preview || !product || !canBuy) return;
    addToCart({ data: { sessionId, productId: product.id, variantId, quantity } }, {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: getGetCartQueryKey({ sessionId }) });
        track("cart_add", { productId: product.id });
        if (directPurchase) setLocation("/checkout");
        else announceCartAdd(product.id);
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

  const other = product ? (lang === "ar" ? product.nameEn : product.nameAr) : null;
  const relatedList = (related.data ?? []).filter((p) => p.id !== product?.id).slice(0, 4);
  const purchaseFacts = [
    { icon: ReceiptText, t: L("الأسعار بالريال السعودي", "Prices in Saudi Riyal"), d: L("تُضاف ضريبة القيمة المضافة حسب إعداد المنتج، وتظهر في السلة قبل الإرسال.", "VAT is added per the product's tax setting and shown in the cart before you submit.") },
    { icon: CreditCard, t: L("الدفع", "Payment"), d: L("الدفع الإلكتروني غير متاح حاليًا؛ يُرسل الطلب غير مدفوع ويتواصل فريقنا معك.", "Online payment is not available yet; the order is sent unpaid and our team contacts you.") },
    { icon: Truck, t: L("الشحن", "Shipping"), d: L("تُحدد رسوم الشحن لاحقًا بعد مراجعة الطلب.", "Shipping is confirmed after the order is reviewed.") },
  ];

  return (
    <div className="pb-28 md:pb-0">
      <div className="fm-container pt-4 md:pt-7">
        <nav aria-label={L("مسار التنقل", "Breadcrumb")} className="mb-4 text-[13px] text-muted-foreground md:mb-7">
          <ol className="flex min-w-0 flex-wrap items-center gap-1">
            <li><Link href="/shop" className="hover:text-primary">{L("المتجر", "Shop")}</Link></li>
            {product && cat && <>
              <li aria-hidden="true"><Crumb className="h-3.5 w-3.5" /></li>
              <li><Link href={`/shop?categoryId=${product.categoryId}`} className="hover:text-primary">{lang === "ar" ? cat.nameAr : cat.nameEn}</Link></li>
              <li aria-hidden="true" className="hidden sm:block"><Crumb className="h-3.5 w-3.5" /></li>
              <li className="hidden max-w-[22rem] truncate text-foreground sm:block">{name}</li>
            </>}
          </ol>
        </nav>

        <div className="grid gap-5 md:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)] md:gap-10 lg:gap-14">
          <div className={`min-w-0 ${product?.media?.some((m) => m.type === "model" && (preview || m.publication === "published")) ? "" : "md:sticky md:top-28 md:self-start"}`}>
            {isLoading ? <Skeleton className="aspect-[4/3] w-full rounded-2xl md:aspect-[5/4]" /> : product ? <ProductGallery product={product} name={name} /> : null}
            {product && (() => {
              const model = (product.media ?? []).find((m) => m.type === "model" && (preview || m.publication === "published"));
              if (!model) return null;
              return (
                <section className="mt-5" aria-label={L("عرض ثلاثي الأبعاد", "3D view")} data-testid="section-product-3d">
                  <h2 className="mb-2 flex items-center gap-2 text-sm font-semibold"><Box className="h-4 w-4 text-primary" />{L("عرض ثلاثي الأبعاد", "3D view")}</h2>
                  <Suspense fallback={<Skeleton className="aspect-square w-full rounded-2xl" />}>
                    <ModelViewer src={model.url} alt={model.alt || name} fallback={galleryImages(product, name,preview)[0]?.url ?? null} className="aspect-square w-full border" />
                  </Suspense>
                </section>
              );
            })()}
          </div>

          <div className="flex min-w-0 flex-col gap-5">
            {isLoading ? (
              <div className="space-y-4"><Skeleton className="h-9 w-3/4" /><Skeleton className="h-6 w-40" /><Skeleton className="h-48 w-full" /><Skeleton className="h-12 w-full" /></div>
            ) : product ? (
              <>
                <div>
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px]">
                    {cat && <Link href={`/shop?categoryId=${product.categoryId}`} className="font-semibold text-primary hover:underline">{lang === "ar" ? cat.nameAr : cat.nameEn}</Link>}
                    {product.productManufacturer && <span className="fm-num text-muted-foreground" dir="ltr">{product.productManufacturer}</span>}
                  </div>
                  <div className="mt-2 flex items-start justify-between gap-3">
                    <h1 className="min-w-0 break-words font-display text-[1.6rem] font-bold leading-[1.3] md:text-[2.1rem]">{name}</h1>
                    <FavoriteButton productId={product.id} name={name} size="md" />
                  </div>
                  {other && other !== name && <p className="mt-1.5 text-start text-sm text-muted-foreground"><bdi>{other}</bdi></p>}
                  <div className="mt-3">
                    {stockUnknown ? (
                      <span data-testid="status-stock-unknown"><StatusPill kind="unavailable">{L("المخزون أو التوفر غير معروف — الشراء معطل", "Stock / availability unknown — purchasing disabled")}</StatusPill></span>
                    ) : available ? (
                      <span data-testid="status-available"><StatusPill kind="available">{L("متاح للطلب", "Available to order")}</StatusPill></span>
                    ) : (
                      <span data-testid="status-unavailable"><StatusPill kind="unavailable">{L("غير متاح حاليًا", "Currently unavailable")}</StatusPill></span>
                    )}
                  </div>
                </div>
                <PackagingInfo packLabel={selectedPack?.packLabel ?? (hasPacks ? null : product.packLabel)}
                  packQuantity={selectedPack?.packQuantity ?? (hasPacks ? null : product.packQuantity)}
                  salesUnit={selectedPack?.salesUnit ?? (hasPacks ? null : product.salesUnit)} />

                <div className="overflow-hidden rounded-2xl border bg-white">
                  {hasPacks && <div className="border-b p-4 sm:p-5"><PackSelector packs={packs} value={variantId} onChange={setVariantId} lang={lang} inspectOnly={preview} /></div>}

                  {/* Price: server values only. Pre-VAT price, rate and VAT-inclusive total are shown separately. */}
                  <div className="p-4 sm:p-5" data-testid="panel-price">
                    {preview && <p className="mb-4 rounded-lg bg-amber-50 p-3 text-xs text-amber-950" data-testid="text-preview-commerce">{L("مسودة — الشراء معطّل. المخزون: ", "Draft — purchasing disabled. Stock: ")}{product.stockQty == null ? L("غير معروف", "Unknown") : product.stockQty}{unitVatRate == null && (!hasPacks || selectedPack) ? L(" · الضريبة غير معروفة", " · VAT unknown") : ""}</p>}
                    {needsPack ? (
                      <div>
                        <p className="text-xs text-muted-foreground">{L("يبدأ من", "From")}</p>
                        {product.price == null ? <span>{L("السعر غير معروف", "Price unknown")}</span> : <Price amount={product.price} className="font-display text-[1.75rem] font-bold" />}
                        <p className="mt-1 text-xs text-muted-foreground">{L("اختر العبوة لعرض السعر النهائي شامل الضريبة.", "Choose a pack to see the final VAT-inclusive price.")}</p>
                      </div>
                    ) : knownUnitPrice == null ? (
                      <p className="text-sm text-muted-foreground" data-testid="text-price-unknown">{L("السعر غير معروف", "Price unknown")}</p>
                    ) : unitWithVat != null ? (
                      <div>
                        <div className="flex flex-wrap items-end justify-between gap-2">
                          <div>
                            <p className="text-xs font-medium text-muted-foreground">{L("السعر شامل ضريبة القيمة المضافة", "Price including VAT")}{quantity > 1 && <span className="fm-num"> · ×{quantity}</span>}</p>
                            <Price amount={unitWithVat * quantity} className="font-display text-[2rem] font-bold leading-tight text-primary" />
                          </div>
                        </div>
                        <dl className="mt-3 grid grid-cols-2 gap-px overflow-hidden rounded-xl border bg-border text-[13px]" data-testid="text-vat-disclosure">
                          {inclusiveBase ? (
                            <div className="col-span-2 bg-[hsl(var(--background))] px-3 py-2.5">
                              <dt className="text-muted-foreground">{L("ضريبة القيمة المضافة", "VAT")}</dt>
                              <dd className="mt-0.5 font-medium">{L(`السعر يشمل ضريبة القيمة المضافة${unitVatRate != null ? ` (${unitVatRate}%)` : ""}.`, `Price includes VAT${unitVatRate != null ? ` (${unitVatRate}%)` : ""}.`)}</dd>
                            </div>
                          ) : (
                            <>
                              <div className="bg-[hsl(var(--background))] px-3 py-2.5"><dt className="text-muted-foreground">{L("السعر قبل الضريبة", "Price before VAT")}</dt><dd className="mt-0.5 font-semibold"><Price amount={unitPrice * quantity} /></dd></div>
                              <div className="bg-[hsl(var(--background))] px-3 py-2.5"><dt className="text-muted-foreground">{L("نسبة الضريبة", "VAT rate")}</dt><dd className="mt-0.5 font-semibold"><bdi className="fm-num" dir="ltr">{unitVatRate}%</bdi></dd></div>
                            </>
                          )}
                        </dl>
                      </div>
                    ) : (
                      <div>
                        <Price amount={unitPrice * quantity} className="font-display text-[2rem] font-bold text-primary" />
                        <p className="mt-1.5 text-xs text-muted-foreground" data-testid="text-vat-disclosure">{taxNote(product.priceTaxInclusion, unitVatRate)} · {L("تُحتسب ضريبة القيمة المضافة عند إتمام الطلب.", "VAT is calculated at checkout.")}</p>
                      </div>
                    )}
                    {!hasPacks && product.compareAtPrice != null && product.price != null && product.compareAtPrice > product.price && (
                      <p className="mt-1.5 flex flex-wrap items-center gap-2 text-sm text-muted-foreground" data-testid="text-compare-at">
                        <span className="fm-strike"><Price amount={product.compareAtPrice * quantity} /></span>
                        <span dir="ltr" className="fm-num rounded-full bg-[hsl(var(--signal))]/12 px-2 py-0.5 text-[11.5px] font-semibold text-[hsl(32_70%_32%)]">−{Math.round((1 - product.price / product.compareAtPrice) * 100)}%</span>
                      </p>
                    )}

                    <div className="mt-5 flex flex-wrap items-center gap-3">
                      <div className="flex items-center rounded-[10px] border bg-white" role="group" aria-labelledby="qty-label">
                        <span className="sr-only" id="qty-label">{t("product.quantity")}</span>
                        <button onClick={() => setQuantity(Math.max(1, quantity - 1))} disabled={quantity <= 1} aria-label={L("إنقاص الكمية", "Decrease quantity")} data-testid="button-qty-dec"
                          className="grid h-12 w-11 place-items-center text-muted-foreground hover:text-foreground disabled:opacity-40"><Minus className="h-4 w-4" /></button>
                        <output className="fm-num w-9 text-center font-semibold" aria-live="polite" data-testid="text-qty">{quantity}</output>
                        <button onClick={() => setQuantity(Math.min(99, quantity + 1))} disabled={quantity >= 99 || (!hasPacks && !!product.stockQty && quantity >= product.stockQty)} aria-label={L("زيادة الكمية", "Increase quantity")} data-testid="button-qty-inc"
                          className="grid h-12 w-11 place-items-center text-muted-foreground hover:text-foreground disabled:opacity-40"><Plus className="h-4 w-4" /></button>
                      </div>
                      <button onClick={() => handleAddToCart(false)} disabled={!canBuy} data-testid="button-add-to-cart"
                        className="fm-btn fm-btn-primary hidden h-12 min-w-0 flex-1 md:inline-flex">
                        {isAdding ? <Loader2 className="h-5 w-5 animate-spin" /> : <ShoppingCart className="h-5 w-5" />}{needsPack ? L("اختر العبوة أولًا", "Choose a pack first") : t("product.add_to_cart")}
                      </button>
                    </div>
                    <button onClick={() => handleAddToCart(true)} disabled={!canBuy} data-testid="button-buy-now"
                      className="fm-btn fm-btn-ink mt-2.5 hidden h-12 w-full md:inline-flex">
                      {t("product.buy_now")}
                    </button>
                  </div>
                </div>

                <ul className="grid gap-3 rounded-2xl border bg-[hsl(var(--plate))] p-4 sm:p-5">
                  {purchaseFacts.map((f) => (
                    <li key={f.t} className="flex gap-3 text-[13px]">
                      <f.icon className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                      <span><span className="font-semibold">{f.t}. </span><span className="text-muted-foreground">{f.d}</span></span>
                    </li>
                  ))}
                </ul>

                {!preview && <OrderTogether product={product} />}

                {(product.description || specs.length > 0 || compat.length > 0) && (
                  <div className="divide-y rounded-2xl border bg-white">
                    {product.description && (
                      <section className="p-4 sm:p-5" aria-labelledby="pd-desc">
                        <h2 id="pd-desc" className="mb-2 font-display font-semibold">{t("product.description")}</h2>
                        <p className="whitespace-pre-line text-sm leading-7 text-muted-foreground">{product.description}</p>
                      </section>
                    )}
                    {specs.length > 0 && (
                      <section className="p-4 sm:p-5" aria-labelledby="pd-specs">
                        <h2 id="pd-specs" className="mb-3 font-display font-semibold">{L("المواصفات", "Specifications")}</h2>
                        <dl className="divide-y rounded-xl border text-sm">
                          {specs.map((s) => <div key={s.k} className="grid grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)] gap-4 px-3 py-2.5"><dt className="text-muted-foreground">{s.k}</dt><dd dir={s.ltr ? "ltr" : undefined} className={`min-w-0 break-all text-start ${s.mono ? "fm-num text-[13px]" : "font-medium"}`}>{s.v}</dd></div>)}
                        </dl>
                      </section>
                    )}
                    {compat.length > 0 && (
                      <section className="p-4 sm:p-5" aria-labelledby="pd-compat" data-testid="section-compatibility">
                        <h2 id="pd-compat" className="mb-3 font-display font-semibold">{L("الأجهزة المتوافقة", "Compatible systems")}</h2>
                        <ul className="flex flex-wrap gap-2">
                          {compat.map((c) => <li key={c.manufacturerEn + c.modelEn} className="rounded-full border bg-[hsl(var(--background))] px-3 py-1 text-xs font-medium">{lang === "ar" ? `${c.manufacturerAr} ${c.modelAr}` : `${c.manufacturerEn} ${c.modelEn}`}</li>)}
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
      </div>

      {relatedList.length > 0 && (
        <section className="mt-14 border-t bg-white py-10 md:mt-20 md:py-14" aria-labelledby="pd-related">
          <div className="fm-container">
            <h2 id="pd-related" className="mb-6 font-display text-xl font-bold md:text-2xl">{L("من الفئة نفسها", "More in this category")}</h2>
            <ul className="grid grid-cols-2 gap-2.5 sm:gap-4 md:grid-cols-4">{relatedList.map((p) => <li key={p.id} className="min-w-0"><ProductCard product={p} /></li>)}</ul>
          </div>
        </section>
      )}
      <Ticks className="mt-0 hidden md:block" />

      {!preview && product && <RecentlyViewed excludeId={product.id} className="border-t py-10 md:py-14" />}

      {/* Mobile sticky purchase bar, above the bottom navigation */}
      {product && (
        <div className="fixed inset-x-0 z-40 border-t bg-white/95 px-4 py-2.5 backdrop-blur-md md:hidden" style={{ bottom: "calc(4rem + env(safe-area-inset-bottom))" }}>
          <div className="mx-auto flex max-w-6xl items-center gap-3">
            <div className="min-w-0 flex-1">
              {needsPack ? <span className="text-xs text-muted-foreground">{L("اختر العبوة", "Choose a pack")}</span>
                : knownUnitPrice == null ? <span className="text-xs text-muted-foreground">{L("السعر غير معروف", "Price unknown")}</span>
                : <Price amount={(unitWithVat ?? unitPrice) * quantity} className="block font-display text-lg font-bold text-primary" />}
              {!needsPack && knownUnitPrice != null && <span className="block text-[10px] text-muted-foreground">{unitWithVat != null ? L("شامل الضريبة", "Incl. VAT") : preview && unitVatRate == null ? L("الضريبة غير معروفة", "VAT unknown") : L("الضريبة عند الدفع", "VAT at checkout")}</span>}
            </div>
            <button onClick={() => handleAddToCart(false)} disabled={!canBuy} data-testid="button-add-to-cart-mobile"
              className="fm-btn fm-btn-primary h-12 shrink-0 px-5 text-sm">
              {isAdding ? <Loader2 className="h-4 w-4 animate-spin" /> : <ShoppingCart className="h-4 w-4" />}{needsPack ? L("اختر العبوة", "Choose pack") : t("product.add_to_cart")}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
