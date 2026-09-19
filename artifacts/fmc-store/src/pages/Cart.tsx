import { Link, useLocation } from "wouter";
import { useGetCart, getGetCartQueryKey, useUpdateCartItem, useRemoveCartItem } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { formatSAR } from "@/lib/format";
import { getSessionId } from "@/lib/session";
import { useI18n } from "@/lib/i18n";
import { Minus, Plus, Trash2, ShoppingBag, ArrowRight, ArrowLeft } from "lucide-react";

export default function Cart() {
  const [, setLocation] = useLocation();
  const sessionId = getSessionId();
  const queryClient = useQueryClient();
  const { lang, dir, t } = useI18n();

  const { data: cart, isLoading } = useGetCart({ sessionId }, { 
    query: { enabled: !!sessionId, queryKey: getGetCartQueryKey({ sessionId }) } 
  });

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
      <div className="container mx-auto px-4 py-16 max-w-5xl">
        <h1 className="text-3xl font-bold mb-8">{t('cart.title')}</h1>
        <div className="grid md:grid-cols-3 gap-8">
          <div className="md:col-span-2 space-y-4">
            <Skeleton className="h-32 w-full" />
            <Skeleton className="h-32 w-full" />
          </div>
          <div className="md:col-span-1">
            <Skeleton className="h-64 w-full" />
          </div>
        </div>
      </div>
    );
  }

  const isEmpty = !cart || cart.items.length === 0;

  if (isEmpty) {
    return (
      <div className="container mx-auto px-4 py-24 text-center max-w-md">
        <div className="bg-secondary/50 w-24 h-24 rounded-full flex items-center justify-center mx-auto mb-6">
          <ShoppingBag className="w-10 h-10 text-muted-foreground" />
        </div>
        <h1 className="text-2xl font-bold mb-3">{t('cart.empty')}</h1>
        <p className="text-muted-foreground mb-8">
          {lang === 'ar' ? 'لم تقم بإضافة أي منتجات إلى سلتك بعد.' : "Looks like you haven't added any products to your cart yet."}
        </p>
        <Link href="/shop">
          <Button size="lg" className="w-full sm:w-auto">{lang === 'ar' ? 'تصفح المنتجات' : 'Browse Products'}</Button>
        </Link>
      </div>
    );
  }

  const ArrowIcon = dir === 'rtl' ? ArrowLeft : ArrowRight;

  return (
    <div className="container mx-auto px-4 py-12 max-w-6xl">
      <h1 className="text-3xl font-bold mb-8 text-foreground">{t('cart.title')}</h1>

      <div className="grid md:grid-cols-3 gap-8 lg:gap-12">
        <div className="md:col-span-2">
          <div className="space-y-4">
            {cart.items.map((item) => (
              <Card key={item.id} className="overflow-hidden shadow-sm hover:shadow transition-shadow">
                <CardContent className="p-0">
                  <div className="flex flex-col sm:flex-row items-center p-4 gap-4">
                    <div className="w-24 h-24 bg-white rounded-md border flex items-center justify-center shrink-0">
                      {item.productImageUrl ? (
                        <img src={item.productImageUrl} alt={item.productName} className="w-full h-full object-contain p-2" />
                      ) : (
                        <PackagePlaceholder />
                      )}
                    </div>
                    
                    <div className="flex-1 flex flex-col justify-between h-full py-1 text-center sm:text-start w-full">
                      <div>
                        <div className="text-xs text-muted-foreground font-mono mb-1" dir="ltr">{item.productSku}</div>
                        <Link href={`/products/${item.productId}`} className="font-medium text-base hover:text-primary transition-colors line-clamp-2">
                          {item.productName}
                        </Link>
                      </div>
                      <div className="font-bold text-primary mt-2">{formatSAR(item.price)}</div>
                    </div>

                    <div className="flex sm:flex-col items-center gap-4 sm:gap-2 shrink-0">
                      <div className="flex items-center border rounded-md">
                        <button 
                          className="p-2 text-muted-foreground hover:text-foreground disabled:opacity-50"
                          onClick={() => handleUpdateQuantity(item.id, item.quantity - 1)}
                          disabled={item.quantity <= 1 || isBusy}
                        >
                          <Minus className="w-4 h-4" />
                        </button>
                        <span className="w-8 text-center font-medium text-sm">{item.quantity}</span>
                        <button 
                          className="p-2 text-muted-foreground hover:text-foreground disabled:opacity-50"
                          onClick={() => handleUpdateQuantity(item.id, item.quantity + 1)}
                          disabled={isBusy}
                        >
                          <Plus className="w-4 h-4" />
                        </button>
                      </div>
                      <button 
                        className="text-sm text-destructive hover:underline flex items-center gap-1 disabled:opacity-50"
                        onClick={() => handleRemove(item.id)}
                        disabled={isBusy}
                      >
                        <Trash2 className="w-4 h-4" /> <span className="hidden sm:inline">{t('common.delete')}</span>
                      </button>
                    </div>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>

        <div className="md:col-span-1">
          <Card className="sticky top-24 bg-card shadow-sm border">
            <CardContent className="p-6">
              <h2 className="text-xl font-bold mb-4">{lang === 'ar' ? 'ملخص الطلب' : 'Order Summary'}</h2>
              
              <div className="space-y-3 mb-6 text-sm">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">{t('cart.subtotal')} ({cart.itemCount})</span>
                  <span className="font-medium">{formatSAR(cart.total)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">{lang === 'ar' ? 'الشحن' : 'Shipping'}</span>
                  <span className="font-medium">{lang === 'ar' ? 'يحسب عند الدفع' : 'Calculated at checkout'}</span>
                </div>
                <div className="border-t pt-3 mt-3 flex justify-between items-end">
                  <span className="font-bold text-base">{t('cart.total')}</span>
                  <span className="font-bold text-2xl text-primary">{formatSAR(cart.total)}</span>
                </div>
              </div>

              <Link href="/checkout">
                <Button size="lg" className="w-full text-base h-12">
                  {t('cart.checkout')} <ArrowIcon className="w-5 h-5 ms-2" />
                </Button>
              </Link>
            </CardContent>
          </Card>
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