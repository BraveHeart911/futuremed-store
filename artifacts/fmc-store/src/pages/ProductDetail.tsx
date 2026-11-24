import { useEffect, useState } from "react";
import { track } from "@/lib/analytics";
import { ProductGallery } from "@/components/ProductGallery";
import { useParams, Link, useLocation } from "wouter";
import { PackSelector } from "@/components/PackSelector";
import { useGetProduct, getGetProductQueryKey, useAddToCart, getGetCartQueryKey } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import { formatSAR } from "@/lib/format";
import { getSessionId } from "@/lib/session";
import { useToast } from "@/hooks/use-toast";
import { ShoppingCart, Info, Check, ArrowLeft, ArrowRight, Minus, Plus } from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { getCategoryDisplay } from "@/lib/categories";

export default function ProductDetail() {
  const { id } = useParams();
  const productId = parseInt(id || "0");
  const [, setLocation] = useLocation();
  const { t, dir, lang } = useI18n();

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

  if (isError) {
    return (
      <div className="container mx-auto px-4 py-16 text-center">
        <h2 className="text-2xl font-bold mb-4">{t('common.error')}</h2>
        <p className="text-muted-foreground mb-8">The product you are looking for does not exist or has been removed.</p>
        <Link href="/shop">
          <Button>{t('nav.shop')}</Button>
        </Link>
      </div>
    );
  }

  const handleAddToCart = (directPurchase = false) => {
    if (!product) return;
    if (hasPacks && variantId == null) return;

    addToCart({ data: { sessionId, productId: product.id, variantId, quantity } }, {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: getGetCartQueryKey({ sessionId }) });

        if (directPurchase) {
          setLocation('/checkout');
        } else {
          toast({
            title: lang === 'ar' ? "تمت الإضافة" : "Added to cart",
            description: `${product.name} ${lang === 'ar' ? "أضيف إلى السلة" : "has been added to your cart."}`
          });
        }
      },
      onError: () => {
        toast({
          title: t('common.error'),
          description: lang === 'ar' ? "فشل إضافة المنتج" : "Failed to add item to cart.",
          variant: "destructive"
        });
      }
    });
  };

  const ArrowIcon = dir === 'rtl' ? ArrowRight : ArrowLeft;
  const packs = product?.variants ?? [];
  const hasPacks = packs.length > 0;
  const selectedPack = packs.find((v) => v.id === variantId) ?? null;
  // Display only; the server re-prices every line from the selected pack.
  const unitPrice = selectedPack?.price ?? product?.price ?? 0;
  const totalPrice = unitPrice * quantity;
  const needsPack = hasPacks && selectedPack == null;

  return (
    <div className="mx-auto max-w-6xl px-4 sm:px-6 py-6 md:py-10">
      <Link href="/shop" className="inline-flex items-center text-sm text-muted-foreground hover:text-primary mb-8 transition-colors">
        <ArrowIcon className="w-4 h-4 me-2" /> {t('nav.shop')}
      </Link>

      <div className="grid md:grid-cols-2 gap-12">
        <div className="min-w-0">
          {isLoading ? <Skeleton className="aspect-square w-full rounded-3xl" /> : product ? (
            <ProductGallery product={product} name={(lang === "ar" ? product.nameAr : product.nameEn) || product.name} />
          ) : null}
        </div>

        {/* Product Details */}
        <div className="flex flex-col min-w-0">
          {isLoading ? (
            <div className="space-y-4">
              <Skeleton className="h-8 w-24 mb-2" />
              <Skeleton className="h-10 w-3/4 mb-4" />
              <Skeleton className="h-6 w-32 mb-8" />
              <Skeleton className="h-12 w-48 mb-8" />
              <Skeleton className="h-24 w-full" />
            </div>
          ) : product ? (
            <>
              <div className="mb-6">
                <div className="flex flex-wrap items-center gap-3 mb-3">
                  <Badge variant="secondary" className="font-normal text-xs">{lang === 'ar' ? getCategoryDisplay(product.categoryName).nameAr : getCategoryDisplay(product.categoryName).nameEn}</Badge>
                  <span className="text-xs text-muted-foreground font-mono break-all">SKU: {product.sku}</span>
                </div>
                <h1 className="font-display text-2xl md:text-4xl font-bold text-foreground mb-4 leading-tight break-words">{(lang === "ar" ? product.nameAr : product.nameEn) || product.name}</h1>
                <div className="flex flex-wrap items-end gap-x-4 gap-y-2 mb-6">
                  <div className="text-3xl font-bold text-primary">{needsPack && <span className="text-base font-medium text-muted-foreground me-2">{lang === 'ar' ? 'يبدأ من' : 'From'}</span>}{formatSAR(totalPrice)}</div>
                  {!hasPacks && product.compareAtPrice && (
                    <div className="text-xl text-muted-foreground line-through mb-1">{formatSAR(product.compareAtPrice * quantity)}</div>
                  )}
                </div>

                <div className="flex items-center gap-2 mb-8">
                  {product.inStock ? (
                    <Badge className="bg-green-100 text-green-800 hover:bg-green-100 px-3 py-1">
                      <Check className="w-3 h-3 me-1" /> {lang === 'ar' ? 'متوفر' : 'In Stock'}
                    </Badge>
                  ) : (
                    <Badge variant="destructive" className="px-3 py-1">{t('product.out_of_stock')}</Badge>
                  )}
                  {product.stockQty && product.stockQty > 0 && product.stockQty < 10 && (
                    <span className="text-sm text-amber-600 font-medium">
                      {lang === 'ar' ? `باقي ${product.stockQty} فقط` : `Only ${product.stockQty} left`}
                    </span>
                  )}
                </div>
              </div>

              {hasPacks && <PackSelector packs={packs} value={variantId} onChange={setVariantId} lang={lang} />}

              <div className="mb-8">
                <label className="block text-sm font-medium mb-3">{t('product.quantity')}</label>
                <div className="flex items-center border rounded-lg w-fit">
                  <button
                    onClick={() => setQuantity(Math.max(1, quantity - 1))}
                    disabled={quantity <= 1}
                    className="p-3 text-muted-foreground hover:text-foreground disabled:opacity-50 transition-colors"
                  >
                    <Minus className="w-4 h-4" />
                  </button>
                  <div className="w-12 text-center font-medium">
                    {quantity}
                  </div>
                  <button
                    onClick={() => setQuantity(quantity + 1)}
                    disabled={!!product.stockQty && quantity >= product.stockQty}
                    className="p-3 text-muted-foreground hover:text-foreground disabled:opacity-50 transition-colors"
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <div className="flex flex-col lg:flex-row gap-4 mb-10">
                <Button
                  size="lg"
                  variant="outline"
                  className="flex-1 text-base h-14"
                  onClick={() => handleAddToCart(false)}
                  disabled={isAdding || !product.inStock || needsPack}
                >
                  <ShoppingCart className="w-5 h-5 me-2" />
                  {t('product.add_to_cart')}
                </Button>
                <Button
                  size="lg"
                  className="flex-1 text-base h-14"
                  onClick={() => handleAddToCart(true)}
                  disabled={isAdding || !product.inStock || needsPack}
                >
                  {t('product.buy_now')}
                </Button>
              </div>

              <div className="border-t pt-8">
                <h3 className="text-lg font-semibold mb-4 flex items-center gap-2">
                  <Info className="w-5 h-5 text-primary" /> {t('product.description')}
                </h3>
                <div className="prose prose-sm max-w-none text-muted-foreground">
                  {product.description ? (
                    <p className="whitespace-pre-line">{product.description}</p>
                  ) : (
                    <p>{lang === 'ar' ? 'لا يوجد وصف تفصيلي لهذا المنتج.' : 'No detailed description available for this product.'}</p>
                  )}
                </div>
              </div>
            </>
          ) : null}
        </div>
      </div>
    </div>
  );
}