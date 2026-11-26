import { useState, useEffect } from "react";
import { Link, useLocation } from "wouter";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { track } from "@/lib/analytics";
import { useGetCart, getGetCartQueryKey, useCreateOrder } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { getSessionId } from "@/lib/session";
import { formatSAR } from "@/lib/format";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent } from "@/components/ui/card";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { ArrowLeft, ArrowRight, AlertTriangle } from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Skeleton } from "@/components/ui/skeleton";
import { useCheckoutQuote } from "@/lib/quote";
import { CheckoutSteps } from "@/components/store/kit";
import { TotalsSummary } from "@/components/TotalsSummary";

export default function Checkout() {
  const [, setLocation] = useLocation();
  const sessionId = getSessionId();
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const { t, dir, lang } = useI18n();

  const checkoutSchema = z.object({
    customerName: z.string().min(2, lang === 'ar' ? 'الاسم مطلوب' : 'Name is required'),
    customerEmail: z.string().email(lang === 'ar' ? 'بريد إلكتروني صالح مطلوب' : 'Valid email is required'),
    customerPhone: z.string().min(8, lang === 'ar' ? 'رقم هاتف صالح مطلوب' : 'Valid phone is required'),
    shippingAddress: z.string().min(10, lang === 'ar' ? 'عنوان الشحن الكامل مطلوب' : 'Full shipping address is required'),
    notes: z.string().optional(),
  });

  type CheckoutFormValues = z.infer<typeof checkoutSchema>;

  const { data: cart, isLoading: isCartLoading } = useGetCart({ sessionId }, {
    query: { enabled: !!sessionId, queryKey: getGetCartQueryKey({ sessionId }) }
  });

  const { mutate: createOrder, isPending: isCreatingOrder } = useCreateOrder();
  const [couponCode, setCouponCode] = useState("");
  // Coupon is only sent to the quote once applied, so typing doesn't re-price on every keystroke.
  const [appliedCoupon, setAppliedCoupon] = useState("");
  const codes = appliedCoupon ? [appliedCoupon] : [];
  const quote = useCheckoutQuote(sessionId, codes, cart?.items.map((i) => `${i.id}:${i.quantity}`).join(",") ?? "");
  const couponInvalid = !!appliedCoupon && !!quote.data?.couponError;
  useEffect(() => { track("checkout_start"); }, []);

  const form = useForm<CheckoutFormValues>({
    resolver: zodResolver(checkoutSchema),
    defaultValues: {
      customerName: "",
      customerEmail: "",
      customerPhone: "",
      shippingAddress: "",
      notes: "",
    },
  });

  useEffect(() => {
    if (!isCartLoading && (!cart || cart.items.length === 0)) {
      setLocation("/cart");
    }
  }, [cart, isCartLoading, setLocation]);

  const onSubmit = (values: CheckoutFormValues) => {
    if (!cart) return;

    createOrder({
      data: {
        sessionId,
        ...values,
        moyasarPaymentId: null, // No payment at checkout
        // Validated and priced on the server; the client never computes discounts.
        ...(codes.length && !couponInvalid ? { couponCodes: codes } : {}),
      } as Parameters<typeof createOrder>[0]["data"]
    }, {
      onSuccess: (order) => {
        track("checkout_complete");
        if (codes.length && !couponInvalid) track("coupon_redeem");
        queryClient.invalidateQueries({ queryKey: getGetCartQueryKey({ sessionId }) });
        toast({
          title: lang === 'ar' ? "تم تقديم الطلب بنجاح" : "Order Placed Successfully",
          description: lang === 'ar' ? `رقم الطلب ${order.orderNumber}` : `Order #${order.orderNumber} has been recorded.`
        });
        setLocation(`/orders/${order.id}`);
      },
      onError: () => {
        quote.refetch();
        toast({
          title: t('common.error'),
          description: lang === 'ar' ? "فشل إتمام الطلب. يرجى المحاولة لاحقاً." : "There was an error creating your order. Please try again.",
          variant: "destructive"
        });
      }
    });
  };

  if (isCartLoading || !cart) return null;

  const ArrowIcon = dir === 'rtl' ? ArrowRight : ArrowLeft;

  return (
    <div className="fm-container max-w-6xl py-6 md:py-10">
      <Link href="/cart" className="inline-flex items-center text-sm text-muted-foreground hover:text-primary mb-5 min-h-11 transition-colors">
        <ArrowIcon className="w-4 h-4 me-2" /> {t('cart.title')}
      </Link>

      <div className="grid lg:grid-cols-3 gap-6 lg:gap-10">
        <div className="lg:col-span-2 min-w-0">
          <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
            <h1 className="font-display text-2xl font-bold md:text-4xl">{t('checkout.title')}</h1>
            <CheckoutSteps current={2} labels={lang === 'ar' ? ['السلة', 'بيانات الطلب', 'التأكيد'] : ['Cart', 'Details', 'Confirmation']} />
          </div>

          <Alert variant="default" className="mb-6 rounded-2xl border-[hsl(38_72%_46%/.35)] bg-[hsl(40_80%_96%)] text-[hsl(32_70%_24%)]">
            <AlertTriangle className="h-5 w-5 !text-[hsl(38_72%_40%)]" />
            <AlertTitle className="font-semibold">{lang === 'ar' ? 'تنبيه الدفع' : 'Payment Notice'}</AlertTitle>
            <AlertDescription className="mt-2 text-sm leading-relaxed">
              {t('checkout.payment_notice')}
            </AlertDescription>
          </Alert>

          <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
              <div className="rounded-2xl border bg-white p-4 sm:p-6">
                <h2 className="font-display text-lg font-semibold mb-5">{t('checkout.details')}</h2>
                <div className="grid sm:grid-cols-2 gap-6">
                  <FormField
                    control={form.control}
                    name="customerName"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>{t('checkout.name')}</FormLabel>
                        <FormControl>
                          <Input placeholder={lang === 'ar' ? 'الاسم' : 'Name'} {...field} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="customerEmail"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>{t('checkout.email')}</FormLabel>
                        <FormControl>
                          <Input type="email" placeholder={lang === 'ar' ? 'البريد الإلكتروني' : 'Email'} {...field} dir="ltr" className={dir === 'rtl' ? 'text-end' : ''} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="customerPhone"
                    render={({ field }) => (
                      <FormItem className="sm:col-span-2">
                        <FormLabel>{t('checkout.phone')}</FormLabel>
                        <FormControl>
                          <Input placeholder={lang === 'ar' ? 'رقم الهاتف' : 'Phone'} {...field} dir="ltr" className={dir === 'rtl' ? 'text-end' : ''} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="shippingAddress"
                    render={({ field }) => (
                      <FormItem className="sm:col-span-2">
                        <FormLabel>{t('checkout.address')}</FormLabel>
                        <FormControl>
                          <Textarea
                            placeholder={lang === 'ar' ? 'المدينة، الحي، الشارع، الرمز البريدي' : 'City, District, Street, Zip Code'}
                            className="min-h-[100px]"
                            {...field}
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="notes"
                    render={({ field }) => (
                      <FormItem className="sm:col-span-2">
                        <FormLabel>{t('checkout.notes')}</FormLabel>
                        <FormControl>
                          <Input placeholder={lang === 'ar' ? 'أية تعليمات خاصة' : 'Special instructions'} {...field} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>
              </div>

              <div className="flex flex-col gap-3 rounded-2xl border bg-white p-4 sm:p-6">
                <label className="block text-sm font-medium">
                  {lang === "ar" ? "رمز القسيمة (اختياري)" : "Coupon code (optional)"}
                  <span className="mt-1 flex gap-2">
                    <input value={couponCode} onChange={(e) => setCouponCode(e.target.value.toUpperCase())} maxLength={32} dir="ltr"
                      data-testid="input-coupon" className="h-11 w-full rounded-xl border bg-white px-3 font-mono" />
                    <Button type="button" variant="outline" className="h-11" onClick={() => setAppliedCoupon(couponCode.trim())} data-testid="button-apply-coupon">
                      {lang === "ar" ? "تطبيق" : "Apply"}
                    </Button>
                  </span>
                </label>
                {couponInvalid && <p role="alert" className="text-sm text-destructive" data-testid="text-coupon-error">{lang === "ar" ? "القسيمة غير متاحة لهذا الطلب." : "This coupon is not available for this order."}</p>}
                <Button type="submit" size="lg" className="h-13 mt-2 w-full rounded-[10px] text-base font-semibold" disabled={isCreatingOrder || !quote.data || quote.data.taxSetupRequired} data-testid="button-submit-order">
                  {isCreatingOrder ? t('common.loading') : t('checkout.submit')}
                </Button>
                <p className="text-center text-xs text-muted-foreground">{t('checkout.pending_disclaimer')}</p>
              </div>
            </form>
          </Form>
        </div>

        <div className="lg:col-span-1">
          <Card className="lg:sticky lg:top-28 bg-white rounded-2xl shadow-none border">
            <CardContent className="p-4 sm:p-6">
              <h2 className="font-display text-lg font-bold mb-4">{t('cart.title')}</h2>

              <div className="space-y-4 mb-6 max-h-[300px] overflow-y-auto hide-scrollbar pe-2">
                {cart.items.map((item) => (
                  <div key={item.id} className="flex justify-between gap-4 text-sm">
                    <div className="flex gap-3">
                      <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg border bg-white p-1">
                        {item.productImageUrl ? (
                          <img src={item.productImageUrl} alt={item.productName} className="w-full h-full object-contain" />
                        ) : (
                          <div className="text-[10px] text-muted-foreground">Img</div>
                        )}
                      </div>
                      <div>
                        <div className="font-medium line-clamp-2 leading-tight">{item.productName}</div>
                        <div className="fm-num mt-1 text-xs text-muted-foreground" dir="ltr" style={{ textAlign: "start" }}>× {item.quantity}</div>
                      </div>
                    </div>
                    <div className="font-bold whitespace-nowrap mt-auto">{formatSAR(item.subtotal)}</div>
                  </div>
                ))}
              </div>

              <div className="border-t pt-4">
                {quote.data ? <TotalsSummary quote={quote.data} /> : quote.isError
                  ? <p role="alert" className="text-sm text-destructive">{lang === 'ar' ? 'تعذر حساب الإجمالي.' : 'Could not calculate totals.'}</p>
                  : <Skeleton className="h-32" />}
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}