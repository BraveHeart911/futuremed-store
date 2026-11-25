import { useParams, Link } from "wouter";
import { useGetOrder, getGetOrderQueryKey, useRequestOrderInvoice } from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { formatSAR } from "@/lib/format";
import { CheckCircle2, Printer, MapPin, Phone, Mail, FileText, Download } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { useI18n } from "@/lib/i18n";
import { getSessionId } from "@/lib/session";
import { useToast } from "@/hooks/use-toast";
import { useState, useEffect } from "react";
import { rememberOrder } from "@/lib/recent-orders";

export default function OrderConfirmation() {
  const { id } = useParams();
  const orderId = parseInt(id || "0");
  const { t, lang } = useI18n();
  const sessionId = getSessionId();
  const { toast } = useToast();

  const [invoiceRequested, setInvoiceRequested] = useState(false);

  const { data: order, isLoading, isError } = useGetOrder(orderId, { sessionId }, {
    query: { enabled: !!orderId, queryKey: getGetOrderQueryKey(orderId, { sessionId }) }
  });

  useEffect(() => { if (order?.id) rememberOrder(order.id); }, [order?.id]);

  const { mutate: requestInvoice, isPending: isRequesting } = useRequestOrderInvoice();

  const handlePrint = () => {
    window.print();
  };

  const handleRequestInvoice = () => {
    requestInvoice({ id: orderId, data: { sessionId } }, {
      onSuccess: () => {
        setInvoiceRequested(true);
        toast({
          title: lang === 'ar' ? 'تم الطلب بنجاح' : 'Invoice Requested',
          description: lang === 'ar' ? 'تم طلب الفاتورة المبدئية بنجاح.' : 'Proforma invoice requested successfully.'
        });
      },
      onError: () => {
        toast({
          title: t('common.error'),
          description: lang === 'ar' ? 'حدث خطأ أثناء طلب الفاتورة' : 'Error requesting invoice.',
          variant: 'destructive'
        });
      }
    });
  };

  if (isLoading) {
    return (
      <div className="container mx-auto px-4 py-16 max-w-4xl">
        <Skeleton className="h-12 w-64 mx-auto mb-8" />
        <Skeleton className="h-64 w-full mb-8" />
        <Skeleton className="h-96 w-full" />
      </div>
    );
  }

  if (isError || !order) {
    return (
      <div className="container mx-auto px-4 py-16 text-center">
        <h2 className="text-2xl font-bold mb-4">{t('common.error')}</h2>
        <p className="text-muted-foreground mb-8">We couldn't find the order details you're looking for.</p>
        <Link href="/">
          <Button>{t('nav.home')}</Button>
        </Link>
      </div>
    );
  }

  const invoiceDownloadUrl = `${import.meta.env.BASE_URL.replace(/\/$/, "")}/api/orders/${orderId}/invoice?sessionId=${sessionId}&lang=${lang}`;

  return (
    <div className="container mx-auto px-4 py-12 max-w-4xl">
      <div className="text-center mb-12 print:hidden">
        <div className="inline-flex items-center justify-center w-16 h-16 rounded-full bg-amber-100 text-amber-600 mb-4">
          <CheckCircle2 className="w-8 h-8" />
        </div>
        <h1 className="text-3xl font-bold mb-2">{t('order.confirmation')}</h1>
        <p className="text-muted-foreground text-lg mb-6 max-w-xl mx-auto leading-relaxed">
          {lang === 'ar'
            ? 'شكراً لتسوقك معنا. لقد استلمنا طلبك، وهو الآن قيد المراجعة والانتظار لعملية الدفع.'
            : 'Thank you for your order. We have received your request, which is currently pending verification and payment.'}
        </p>
        <div className="flex flex-wrap items-center justify-center gap-4">
          <Button onClick={handlePrint} variant="outline" className="gap-2">
            <Printer className="w-4 h-4" /> {lang === 'ar' ? 'طباعة الملخص' : 'Print Summary'}
          </Button>
          {!invoiceRequested ? (
            <Button onClick={handleRequestInvoice} variant="secondary" className="gap-2" disabled={isRequesting}>
              <FileText className="w-4 h-4" /> {t('order.request_invoice')}
            </Button>
          ) : (
            <Button asChild variant="default" className="gap-2 bg-primary text-primary-foreground">
              <a href={invoiceDownloadUrl} target="_blank" rel="noreferrer">
                <Download className="w-4 h-4" /> {t('order.download_invoice')}
              </a>
            </Button>
          )}
        </div>
      </div>

      <div className="bg-white p-8 rounded-xl border shadow-sm print:shadow-none print:border-none print:p-0">
        {/* Invoice Header */}
        <div className="flex flex-col sm:flex-row justify-between items-start gap-6 border-b pb-8 mb-8">
          <div className="flex items-center gap-4">
            <img src="/fmc-logo.jpg" alt="FMC Logo" className="h-16 w-auto" />
            <div>
              <div className="font-bold text-xl text-primary">Future Med Company</div>
              <div className="text-sm font-medium text-muted-foreground">شركة مستقبل الطب التجارية</div>
            </div>
          </div>
          <div className="text-start sm:text-end">
            <div className="text-2xl font-mono font-bold text-foreground mb-1">#{order.orderNumber}</div>
            <div className="text-sm text-muted-foreground mb-3">
              {t('order.date')}: {new Date(order.createdAt).toLocaleDateString(lang === 'ar' ? 'ar-SA' : 'en-US')}
            </div>
            <div className="flex flex-wrap gap-2 sm:justify-end">
              <Badge variant="outline" className="capitalize px-3 py-1 bg-secondary/50">
                {t('order.status')}: {t('order.pending')}
              </Badge>
              <Badge variant="destructive" className="capitalize px-3 py-1">
                {t('order.unpaid')}
              </Badge>
            </div>
          </div>
        </div>

        {/* Customer Details */}
        <div className="grid md:grid-cols-2 gap-8 mb-8">
          <div>
            <h3 className="text-sm font-bold text-muted-foreground uppercase tracking-wider mb-4">
              {lang === 'ar' ? 'التفاصيل' : 'Billed To'}
            </h3>
            <div className="font-medium text-lg mb-2">{order.customerName}</div>
            <div className="space-y-1 text-sm text-muted-foreground">
              <div className="flex items-center gap-2"><Mail className="w-4 h-4 shrink-0" /> <span dir="ltr">{order.customerEmail}</span></div>
              <div className="flex items-center gap-2"><Phone className="w-4 h-4 shrink-0" /> <span dir="ltr">{order.customerPhone}</span></div>
            </div>
          </div>
          <div>
            <h3 className="text-sm font-bold text-muted-foreground uppercase tracking-wider mb-4">
              {lang === 'ar' ? 'عنوان الشحن' : 'Shipped To'}
            </h3>
            <div className="flex items-start gap-2 text-sm text-foreground">
              <MapPin className="w-4 h-4 text-muted-foreground mt-0.5 shrink-0" />
              <p className="whitespace-pre-line">{order.shippingAddress}</p>
            </div>
            {order.notes && (
              <div className="mt-4 p-3 bg-secondary/30 rounded-lg border text-sm">
                <span className="font-semibold text-xs uppercase text-muted-foreground block mb-1">
                  {lang === 'ar' ? 'ملاحظات:' : 'Notes:'}
                </span>
                {order.notes}
              </div>
            )}
          </div>
        </div>

        {/* Order Items */}
        <div>
          <h3 className="text-sm font-bold text-muted-foreground uppercase tracking-wider mb-4">
            {lang === 'ar' ? 'المنتجات' : 'Order Summary'}
          </h3>
          <div className="border rounded-lg overflow-hidden">
            <table className="w-full text-sm">
              <thead className="bg-secondary/50 text-muted-foreground text-start">
                <tr>
                  <th className="p-4 font-medium text-start">{lang === 'ar' ? 'المنتج' : 'Item'}</th>
                  <th className="p-4 font-medium text-center">{t('product.quantity')}</th>
                  <th className="p-4 font-medium text-end">{t('product.price')}</th>
                  <th className="p-4 font-medium text-end">{lang === 'ar' ? 'المجموع' : 'Total'}</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {order.items.map((item) => (
                  <tr key={item.id}>
                    <td className="p-4 text-start">
                      <div className="font-medium text-foreground">{item.productName}</div>
                      <div className="text-xs text-muted-foreground font-mono mt-1" dir="ltr">{item.productSku}</div>
                    </td>
                    <td className="p-4 text-center font-medium">{item.quantity}</td>
                    <td className="p-4 text-end text-muted-foreground whitespace-nowrap">{formatSAR(item.price)}</td>
                    <td className="p-4 text-end font-bold whitespace-nowrap">{formatSAR(item.lineTotal ?? item.subtotal)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Total */}
        <div className="flex justify-end mt-8">
          <div className="w-full sm:w-1/2 md:w-1/3 space-y-3 border-t pt-4">
            {/* Immutable server snapshot; legacy orders without a stored subtotal show only the total. */}
            {order.subtotal != null && (
              <div className="flex justify-between text-sm">
                <span className="text-muted-foreground">{t('cart.subtotal')}</span>
                <span className="font-medium" data-testid="text-order-subtotal">{formatSAR(order.subtotal)}</span>
              </div>
            )}
            {!!order.discountTotal && (
              <div className="flex justify-between text-sm">
                <span className="text-muted-foreground">{lang === 'ar' ? 'الخصم' : 'Discount'}</span>
                <span className="font-medium" data-testid="text-order-discount">−{formatSAR(order.discountTotal)}</span>
              </div>
            )}
            {order.taxableBase != null && (
              <div className="flex justify-between text-sm">
                <span className="text-muted-foreground">{lang === 'ar' ? 'المبلغ الخاضع للضريبة' : 'Taxable amount'}</span>
                <span className="font-medium" data-testid="text-order-taxable-base">{formatSAR(order.taxableBase)}</span>
              </div>
            )}
            {order.vatTotal != null && (
              <div className="flex justify-between text-sm">
                <span className="text-muted-foreground">{lang === 'ar' ? 'ضريبة القيمة المضافة' : 'VAT'} ({[...new Set(order.items.map((i) => i.vatRate).filter((r): r is number => r != null))].map((r) => `${r}%`).join(" / ") || "0%"}){order.items.some((i) => i.priceTaxInclusion === 'exclusive' && (i.vatRate ?? 0) > 0) ? (lang === 'ar' ? ' — تُضاف للسعر' : ' — added to price') : ''}</span>
                <span className="font-medium" data-testid="text-order-vat">{formatSAR(order.vatTotal)}</span>
              </div>
            )}
            <div className="flex justify-between text-sm">
              <span className="text-muted-foreground">{lang === 'ar' ? 'الشحن' : 'Shipping'}</span>
              <span className="font-medium">{order.shippingTotal == null ? (lang === 'ar' ? 'يُحدد لاحقًا' : 'To be confirmed') : formatSAR(order.shippingTotal)}</span>
            </div>
            <div className="border-t pt-3 mt-3 flex justify-between items-end">
              <span className="font-bold text-lg">{t('cart.total')}</span>
              <span className="font-bold text-2xl text-primary">{formatSAR(order.total)}</span>
            </div>
          </div>
        </div>

      </div>

      <div className="mt-8 text-center print:hidden">
        <Link href="/shop">
          <Button variant="outline">{t('nav.shop')}</Button>
        </Link>
      </div>
    </div>
  );
}