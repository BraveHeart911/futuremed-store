import { useState } from "react";
import { Link } from "wouter";
import { useQueryClient } from "@tanstack/react-query";
import { FileText, Download, Search, Loader2, Receipt } from "lucide-react";
import { useGetOrder, getGetOrderQueryKey, useRequestOrderInvoice } from "@workspace/api-client-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { PageHeader } from "@/components/PageHeader";
import { Price } from "@/components/ProductCard";
import { getSessionId } from "@/lib/session";
import { getRecentOrders } from "@/lib/recent-orders";
import { useI18n } from "@/lib/i18n";
import { useL, apiBase } from "@/lib/l";

function OrderInvoicePanel({ orderId }: { orderId: number }) {
  const L = useL();
  const { lang } = useI18n();
  const sessionId = getSessionId();
  const qc = useQueryClient();
  const key = getGetOrderQueryKey(orderId, { sessionId });
  const { data: order, isLoading, isError } = useGetOrder(orderId, { sessionId }, { query: { queryKey: key, enabled: orderId > 0 } });
  const req = useRequestOrderInvoice();
  const [err, setErr] = useState<string | null>(null);

  if (isLoading) return <Skeleton className="h-48 rounded-2xl" />;
  if (isError || !order) {
    return (
      <div className="rounded-2xl border border-dashed p-6 text-sm text-muted-foreground" data-testid="status-order-not-found">
        {L("لم نجد هذا الطلب على هذا الجهاز. يمكن طلب الفاتورة فقط من نفس المتصفح الذي أُنشئ منه الطلب.", "Order not found for this device. Invoices can only be requested from the browser that placed the order.")}
      </div>
    );
  }

  const requested = !!order.invoiceRequestedAt;
  const url = `${apiBase}/api/orders/${order.id}/invoice?sessionId=${encodeURIComponent(sessionId)}&lang=${lang}`;
  return (
    <div className="rounded-2xl border bg-card p-5 sm:p-6 fm-rise" data-testid={`panel-order-${order.id}`}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="fm-eyebrow text-muted-foreground">{L("رقم الطلب", "Order number")}</p>
          <p className="font-mono text-lg font-semibold" dir="ltr">{order.orderNumber}</p>
        </div>
        <Price amount={order.total} className="font-display text-xl font-bold text-primary" />
      </div>
      <p className="mt-3 text-sm text-muted-foreground">{order.items.length} {L("صنف", "items")} · {new Date(order.createdAt).toLocaleDateString(lang === "ar" ? "ar-SA" : "en-GB")}</p>
      <div className="mt-5 flex flex-wrap gap-2">
        {!requested ? (
          <Button
            onClick={() => {
              setErr(null);
              req.mutate({ id: order.id, data: { sessionId } }, {
                onSuccess: (o) => qc.setQueryData(key, o),
                onError: () => setErr(L("تعذر طلب الفاتورة. حاول مرة أخرى.", "Could not request the invoice. Try again.")),
              });
            }}
            disabled={req.isPending}
            className="rounded-full"
            data-testid="button-request-invoice"
          >
            {req.isPending ? <Loader2 className="h-4 w-4 me-2 animate-spin" /> : <FileText className="h-4 w-4 me-2" />}
            {L("طلب فاتورة مبدئية", "Request proforma invoice")}
          </Button>
        ) : (
          <Button asChild className="rounded-full"><a href={url} target="_blank" rel="noreferrer" data-testid="link-download-invoice"><Download className="h-4 w-4 me-2" />{L("عرض / تحميل الفاتورة", "View / download invoice")}</a></Button>
        )}
        <Button asChild variant="outline" className="rounded-full"><Link href={`/orders/${order.id}`} data-testid="link-order-detail">{L("تفاصيل الطلب", "Order details")}</Link></Button>
      </div>
      {err && <p role="alert" className="mt-3 text-sm text-destructive">{err}</p>}
    </div>
  );
}

export default function InvoiceRequest() {
  const L = useL();
  const recent = getRecentOrders();
  const [input, setInput] = useState("");
  const [active, setActive] = useState<number | null>(recent[0] ?? null);

  return (
    <div>
      <PageHeader eyebrow="INVOICE" title={L("طلب فاتورة", "Invoice request")} lead={L("اطلب فاتورة مبدئية لطلب قمت به كضيف من هذا المتصفح، ثم حمّلها بصيغة قابلة للطباعة.", "Request a proforma for a guest order you placed from this browser, then download a printable copy.")} />
      <div className="mx-auto max-w-3xl px-4 sm:px-6 py-10 space-y-6">
        <form
          onSubmit={(e) => { e.preventDefault(); const n = parseInt(input, 10); if (n > 0) setActive(n); }}
          className="flex gap-2"
        >
          <Input value={input} onChange={(e) => setInput(e.target.value.replace(/\D/g, ""))} inputMode="numeric" dir="ltr" placeholder={L("المعرّف الرقمي للطلب (من رابط التأكيد)", "Numeric order ID (from confirmation link)")} className="h-12 rounded-full" data-testid="input-order-id" />
          <Button type="submit" className="h-12 rounded-full px-5" data-testid="button-find-order"><Search className="h-4 w-4" /><span className="sr-only">{L("بحث", "Find")}</span></Button>
        </form>

        {recent.length > 0 && (
          <div>
            <p className="fm-eyebrow text-muted-foreground mb-2">{L("طلبات هذا الجهاز", "Orders on this device")}</p>
            <div className="flex flex-wrap gap-2">
              {recent.map((id) => (
                <button key={id} onClick={() => setActive(id)} data-testid={`button-recent-order-${id}`} className={`rounded-full border px-3 py-1.5 font-mono text-sm ${active === id ? "border-primary bg-secondary text-primary" : "hover:bg-secondary/60"}`} dir="ltr">#{id}</button>
              ))}
            </div>
          </div>
        )}

        {active ? (
          <OrderInvoicePanel key={active} orderId={active} />
        ) : (
          <div className="rounded-3xl border border-dashed p-10 text-center" data-testid="status-invoice-empty">
            <Receipt className="mx-auto h-8 w-8 text-primary/50 mb-3" />
            <p className="text-muted-foreground text-sm">{L("لا توجد طلبات محفوظة على هذا الجهاز بعد.", "No orders saved on this device yet.")}</p>
            <Link href="/shop" className="mt-4 inline-block rounded-full bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground">{L("ابدأ التسوق", "Start shopping")}</Link>
          </div>
        )}
      </div>
    </div>
  );
}
