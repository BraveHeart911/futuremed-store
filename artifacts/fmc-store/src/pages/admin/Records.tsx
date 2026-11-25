import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/lib/i18n";
import { useL } from "@/lib/l";
import { adminFetch } from "@/lib/admin-auth";
import { formatSAR } from "@/lib/format";

type L = (ar: string, en: string) => string;
const fmtDate = (s: string | null, lang: string) => (s ? new Date(s).toLocaleString(lang === "ar" ? "ar-SA" : "en-GB") : "—");
const input = "mt-1 h-9 w-full rounded-md border bg-background px-2 text-sm";

function Head({ title, lead }: { title: string; lead: string }) {
  return (
    <div>
      <h1 className="font-display text-2xl font-bold">{title}</h1>
      <p className="text-sm text-muted-foreground mt-1 max-w-3xl">{lead}</p>
    </div>
  );
}
function Failed({ onRetry }: { onRetry: () => void }) {
  const L = useL();
  return <div role="alert" className="rounded-xl border border-destructive/30 bg-destructive/5 p-5 text-sm" data-testid="status-error">{L("تعذر تحميل البيانات.", "Could not load data.")} <button className="underline" onClick={onRetry}>{L("إعادة المحاولة", "Retry")}</button></div>;
}

// ------------------------------------------------------------ invoices
type DocType = "proforma" | "tax_invoice_pending_erp";
type InvoiceRow = { orderId: number; orderNumber: string; createdAt: string; customerName: string; customerEmail: string; status: string; paymentStatus: string;
  invoiceRequestedAt: string | null; subtotal: number | null; discountTotal: number | null; vatTotal: number | null; total: number; documentType: DocType; isTaxInvoice: false };
type InvoiceItem = { id: number; productName: string; productSku: string; packLabel: string | null; quantity: number; price: number; subtotal: number;
  discountAmount: number | null; vatRate: number | null; priceTaxInclusion: string | null; vatAmount: number | null; lineTotal: number | null };
type InvoiceDetail = InvoiceRow & { customerPhone: string; shippingAddress: string; taxableBase: number | null; shippingTotal: number | null; items: InvoiceItem[] };

const docLabel = (t: DocType, L: L) => (t === "proforma" ? L("فاتورة مبدئية (غير مدفوعة) — ليست فاتورة ضريبية", "Proforma (unpaid) — not a tax invoice")
  : L("مدفوع — الفاتورة الضريبية بانتظار ERP", "Paid — tax invoice pending ERP"));
const money = (v: number | null) => (v == null ? "—" : formatSAR(v));

export function AdminInvoices() {
  const L = useL();
  const { lang } = useI18n();
  const [f, setF] = useState({ status: "", requested: "", from: "", to: "", customer: "", order: "" });
  const [open, setOpen] = useState<number | null>(null);
  const qs = new URLSearchParams(Object.entries(f).filter(([, v]) => v.trim()) as [string, string][]).toString();
  const q = useQuery({ queryKey: ["/api/admin/invoices", qs], queryFn: () => adminFetch<InvoiceRow[]>(`/api/admin/invoices${qs ? `?${qs}` : ""}`) });
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value });
  return (
    <div className="space-y-6">
      <Head title={L("الفواتير", "Invoices")} lead={L("مستندات مشتقة من الطلبات. الطلبات غير المدفوعة فواتير مبدئية فقط. لا يُصدر هذا المتجر فواتير ضريبية؛ الفاتورة الضريبية تصدر من نظام ERP بعد ربطه.", "Documents derived from orders. Unpaid orders are proforma only. This store never issues tax invoices; the tax invoice comes from the ERP once it is connected.")} />
      <div className="grid gap-3 rounded-xl border bg-card p-4 sm:grid-cols-3 lg:grid-cols-6" data-testid="form-invoice-filters">
        <label className="text-xs text-muted-foreground">{L("نوع المستند", "Document")}
          <select className={input} value={f.status} onChange={set("status")} data-testid="select-invoice-status">
            <option value="">{L("الكل", "All")}</option><option value="proforma">{L("مبدئية", "Proforma")}</option><option value="tax_invoice_pending_erp">{L("مدفوع، بانتظار ERP", "Paid, pending ERP")}</option>
          </select></label>
        <label className="text-xs text-muted-foreground">{L("طلب الفاتورة", "Invoice requested")}
          <select className={input} value={f.requested} onChange={set("requested")} data-testid="select-invoice-requested">
            <option value="">{L("الكل", "All")}</option><option value="yes">{L("نعم", "Yes")}</option><option value="no">{L("لا", "No")}</option>
          </select></label>
        <label className="text-xs text-muted-foreground">{L("من", "From")}<input type="date" className={input} value={f.from} onChange={set("from")} data-testid="input-invoice-from" /></label>
        <label className="text-xs text-muted-foreground">{L("إلى", "To")}<input type="date" className={input} value={f.to} onChange={set("to")} data-testid="input-invoice-to" /></label>
        <label className="text-xs text-muted-foreground">{L("العميل", "Customer")}<input className={input} value={f.customer} maxLength={120} onChange={set("customer")} data-testid="input-invoice-customer" /></label>
        <label className="text-xs text-muted-foreground">{L("رقم الطلب", "Order")}<input className={input} dir="ltr" value={f.order} maxLength={60} onChange={set("order")} data-testid="input-invoice-order" /></label>
      </div>
      {q.isLoading ? <Skeleton className="h-40 rounded-xl" /> : q.isError ? <Failed onRetry={() => q.refetch()} /> : !q.data?.length ? (
        <p className="rounded-xl border bg-card p-6 text-sm text-muted-foreground" data-testid="text-invoices-empty">{L("لا توجد مستندات مطابقة.", "No matching documents.")}</p>
      ) : (
        <div className="overflow-x-auto rounded-xl border bg-card">
          <table className="w-full text-sm" data-testid="table-invoices">
            <thead className="bg-secondary/50 text-muted-foreground"><tr>{[L("الطلب", "Order"), L("التاريخ", "Date"), L("العميل", "Customer"), L("المستند", "Document"), L("الضريبة", "VAT"), L("الإجمالي", "Total"), ""].map((h, i) => <th key={i} className="p-3 text-start font-medium">{h}</th>)}</tr></thead>
            <tbody>{q.data.map(r => (
              <tr key={r.orderId} className="border-t" data-testid={`row-invoice-${r.orderId}`}>
                <td className="p-3 font-mono" dir="ltr">{r.orderNumber}</td>
                <td className="p-3">{fmtDate(r.createdAt, lang)}</td>
                <td className="p-3">{r.customerName}<div className="text-xs text-muted-foreground" dir="ltr">{r.customerEmail}</div></td>
                <td className="p-3"><span className={`rounded px-2 py-0.5 text-xs font-semibold ${r.documentType === "proforma" ? "bg-amber-100 text-amber-900" : "bg-sky-100 text-sky-900"}`}>{docLabel(r.documentType, L)}</span></td>
                <td className="p-3">{money(r.vatTotal)}</td>
                <td className="p-3 font-semibold">{formatSAR(r.total)}</td>
                <td className="p-3"><Button size="sm" variant="outline" onClick={() => setOpen(open === r.orderId ? null : r.orderId)} data-testid={`button-invoice-${r.orderId}`}>{open === r.orderId ? L("إخفاء", "Hide") : L("التفاصيل", "Details")}</Button></td>
              </tr>))}</tbody>
          </table>
        </div>
      )}
      {open != null && <InvoiceDetailPanel id={open} />}
    </div>
  );
}

function InvoiceDetailPanel({ id }: { id: number }) {
  const L = useL();
  const q = useQuery({ queryKey: ["/api/admin/invoices", id], queryFn: () => adminFetch<InvoiceDetail>(`/api/admin/invoices/${id}`) });
  if (q.isLoading) return <Skeleton className="h-40 rounded-xl" />;
  if (q.isError || !q.data) return <Failed onRetry={() => q.refetch()} />;
  const d = q.data;
  const row = (label: string, v: number | null) => <div className="flex justify-between gap-6"><span className="text-muted-foreground">{label}</span><span>{money(v)}</span></div>;
  return (
    <div className="rounded-xl border bg-card p-5 space-y-4" data-testid="panel-invoice-detail">
      <div className={`rounded-md p-3 text-sm font-semibold ${d.documentType === "proforma" ? "bg-amber-100 text-amber-900" : "bg-sky-100 text-sky-900"}`}>{docLabel(d.documentType, L)}</div>
      <p className="text-sm"><span className="font-mono" dir="ltr">{d.orderNumber}</span> · {d.customerName} · <span dir="ltr">{d.customerPhone}</span><br /><span className="text-muted-foreground">{d.shippingAddress}</span></p>
      <div className="overflow-x-auto">
        <table className="w-full text-xs border">
          <thead className="bg-secondary/50"><tr>{[L("المنتج", "Product"), L("الكمية", "Qty"), L("السعر", "Price"), L("الخصم", "Discount"), L("نسبة الضريبة", "VAT rate"), L("الضريبة", "VAT"), L("الإجمالي", "Line total")].map(h => <th key={h} className="p-2 text-start">{h}</th>)}</tr></thead>
          <tbody>{d.items.map(i => (
            <tr key={i.id} className="border-t"><td className="p-2">{i.productName}<div className="font-mono text-muted-foreground" dir="ltr">{i.productSku}</div></td><td className="p-2">{i.quantity}</td><td className="p-2">{formatSAR(i.price)}</td>
              <td className="p-2">{money(i.discountAmount)}</td><td className="p-2">{i.vatRate == null ? "—" : `${i.vatRate}%`}</td><td className="p-2">{money(i.vatAmount)}</td><td className="p-2">{money(i.lineTotal ?? i.subtotal)}</td></tr>))}</tbody>
        </table>
      </div>
      <div className="ms-auto max-w-xs space-y-1 text-sm">
        {row(L("المجموع الفرعي", "Subtotal"), d.subtotal)}{row(L("الخصم", "Discount"), d.discountTotal)}{row(L("الوعاء الضريبي", "Taxable base"), d.taxableBase)}
        {row(L("ضريبة القيمة المضافة", "VAT"), d.vatTotal)}
        <div className="flex justify-between gap-6"><span className="text-muted-foreground">{L("الشحن", "Shipping")}</span><span>{d.shippingTotal == null ? L("غير مُعد", "Not configured") : formatSAR(d.shippingTotal)}</span></div>
        <div className="flex justify-between gap-6 border-t pt-1 font-bold"><span>{L("الإجمالي", "Total")}</span><span>{formatSAR(d.total)}</span></div>
      </div>
    </div>
  );
}

// ------------------------------------------------------------ inventory
type InvRow = { kind: "product" | "variant"; productId: number; variantId: number | null; nameEn: string | null; nameAr: string | null; packLabel: string | null; status: string;
  category: string | null; sku: string | null; barcode: string | null; stockQty: number | null; stockState: "unknown" | "manual"; availableForSale: boolean | null; lastSync: string | null; syncState: string };
type Inventory = { source: { label: string; connected: boolean }; lastSync: string | null; syncState: string; rows: InvRow[] };

export function AdminInventory() {
  const L = useL();
  const { lang } = useI18n();
  const q = useQuery({ queryKey: ["/api/admin/inventory"], queryFn: () => adminFetch<Inventory>("/api/admin/inventory") });
  return (
    <div className="space-y-6">
      <Head title={L("المخزون", "Inventory")} lead={L("المخزون غير المعروف يظهر «غير معروف / لم تتم المزامنة» ولا يُعرض كصفر. مصدر المخزون المقصود هو Smart Life ERP وهو غير متصل.", "Unknown stock shows as “Unknown / Not synced”, never as zero. The intended stock source is Smart Life ERP, which is not connected.")} />
      {q.isLoading ? <Skeleton className="h-40 rounded-xl" /> : q.isError || !q.data ? <Failed onRetry={() => q.refetch()} /> : (
        <>
          <div className="flex flex-wrap gap-3 text-sm" data-testid="panel-inventory-source">
            <span className="rounded border px-3 py-1">{L("المصدر", "Source")}: {q.data.source.connected ? q.data.source.label : L("Smart Life ERP (غير متصل)", "Smart Life ERP (not connected)")}</span>
            <span className="rounded border px-3 py-1">{L("آخر مزامنة", "Last sync")}: {q.data.lastSync ? fmtDate(q.data.lastSync, lang) : L("لم تتم", "Never")}</span>
          </div>
          <div className="overflow-x-auto rounded-xl border bg-card">
            <table className="w-full text-sm" data-testid="table-inventory">
              <thead className="bg-secondary/50 text-muted-foreground"><tr>{[L("المنتج / العبوة", "Product / pack"), L("الحالة", "Status"), "SKU", L("الباركود", "Barcode"), L("المخزون", "Stock"), L("المصدر", "Source"), L("آخر مزامنة", "Last sync"), L("حالة المزامنة", "Sync state")].map(h => <th key={h} className="p-3 text-start font-medium">{h}</th>)}</tr></thead>
              <tbody>{q.data.rows.map(r => (
                <tr key={`${r.productId}-${r.variantId ?? "p"}`} className={`border-t ${r.kind === "variant" ? "bg-secondary/20" : ""}`} data-testid={`row-inventory-${r.productId}-${r.variantId ?? "p"}`}>
                  <td className="p-3">{r.kind === "variant" ? <span className="ps-4">↳ {r.packLabel}</span> : (lang === "ar" ? r.nameAr ?? r.nameEn : r.nameEn ?? r.nameAr)}</td>
                  <td className="p-3">{r.status === "draft" ? L("مسودة", "Draft") : r.status}</td>
                  <td className="p-3 font-mono" dir="ltr">{r.sku ?? "—"}</td>
                  <td className="p-3 font-mono" dir="ltr">{r.barcode ?? "—"}</td>
                  <td className="p-3">{r.stockState === "unknown" ? <span className="text-amber-700">{L("غير معروف / لم تتم المزامنة", "Unknown / Not synced")}</span> : r.stockQty}</td>
                  <td className="p-3">{r.stockState === "unknown" ? "Smart Life" : L("يدوي", "Manual")}</td>
                  <td className="p-3">{r.lastSync ? fmtDate(r.lastSync, lang) : "—"}</td>
                  <td className="p-3">{L("لم تتم المزامنة", "Not synced")}</td>
                </tr>))}</tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}

// ------------------------------------------------------------ warranty
type WarrantyRow = { id: number; brand: string; scope: string; termsAr: string; termsEn: string; approved: boolean; updatedAt: string };
const empty = { brand: "", scope: "", termsAr: "", termsEn: "" };

export function AdminWarranty() {
  const L = useL();
  const qc = useQueryClient();
  const [form, setForm] = useState(empty);
  const [err, setErr] = useState<string | null>(null);
  const key = ["/api/admin/warranty"];
  const q = useQuery({ queryKey: key, queryFn: () => adminFetch<WarrantyRow[]>("/api/admin/warranty") });
  const create = useMutation({
    mutationFn: () => adminFetch("/api/admin/warranty", { method: "POST", body: JSON.stringify({ ...form, approved: false }) }),
    onSuccess: () => { setForm(empty); setErr(null); qc.invalidateQueries({ queryKey: key }); },
    onError: () => setErr(L("تحقق من الحقول", "Check the fields")),
  });
  const toggle = useMutation({
    mutationFn: (r: WarrantyRow) => adminFetch(`/api/admin/warranty/${r.id}`, { method: "PATCH", body: JSON.stringify({ approved: !r.approved }) }),
    onSuccess: () => qc.invalidateQueries({ queryKey: key }),
  });
  const set = (k: keyof typeof empty) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setForm({ ...form, [k]: e.target.value });
  return (
    <div className="space-y-6">
      <Head title={L("الضمان", "Warranty")} lead={L("أدخل فقط شروط الضمان التي اعتمدها المالك. لا يظهر للعملاء إلا ما يُعلَّم «معتمد»؛ وبدونه يرون «تواصل مع Future Medical لتأكيد تغطية الضمان».", "Enter only owner-approved warranty terms. Customers see only entries marked Approved; otherwise they see “Contact Future Medical to confirm warranty coverage”.")} />
      <div className="grid gap-3 rounded-xl border bg-card p-4 md:grid-cols-2" data-testid="form-warranty">
        <label className="text-xs text-muted-foreground">{L("العلامة", "Brand")}<input className={input} value={form.brand} onChange={set("brand")} data-testid="input-warranty-brand" /></label>
        <label className="text-xs text-muted-foreground">{L("النطاق", "Scope")}<input className={input} value={form.scope} onChange={set("scope")} data-testid="input-warranty-scope" /></label>
        <label className="text-xs text-muted-foreground">{L("الشروط (عربي)", "Terms (Arabic)")}<textarea className="mt-1 min-h-20 w-full rounded-md border bg-background p-2 text-sm" dir="rtl" value={form.termsAr} onChange={set("termsAr")} data-testid="input-warranty-ar" /></label>
        <label className="text-xs text-muted-foreground">{L("الشروط (إنجليزي)", "Terms (English)")}<textarea className="mt-1 min-h-20 w-full rounded-md border bg-background p-2 text-sm" dir="ltr" value={form.termsEn} onChange={set("termsEn")} data-testid="input-warranty-en" /></label>
        <div className="md:col-span-2 flex items-center gap-3">
          <Button disabled={create.isPending} onClick={() => create.mutate()} data-testid="button-warranty-create">{L("حفظ كمسودة", "Save as draft")}</Button>
          {err && <span role="alert" className="text-sm text-destructive">{err}</span>}
        </div>
      </div>
      {q.isLoading ? <Skeleton className="h-24" /> : q.isError ? <Failed onRetry={() => q.refetch()} /> : !q.data?.length ? (
        <p className="rounded-xl border bg-card p-6 text-sm text-muted-foreground" data-testid="text-warranty-empty">{L("لا توجد شروط ضمان معتمدة. يعرض المتجر رسالة التواصل المحايدة.", "No approved warranty terms. The storefront shows the neutral contact message.")}</p>
      ) : (
        <div className="space-y-3">{q.data.map(r => (
          <div key={r.id} className="rounded-xl border bg-card p-4 text-sm" data-testid={`card-warranty-${r.id}`}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="font-semibold">{r.brand} · {r.scope}</p>
              <div className="flex items-center gap-2">
                <span className={`rounded px-2 py-0.5 text-xs font-semibold ${r.approved ? "bg-emerald-100 text-emerald-900" : "bg-secondary"}`}>{r.approved ? L("معتمد", "Approved") : L("مسودة", "Draft")}</span>
                <Button size="sm" variant="outline" disabled={toggle.isPending} onClick={() => toggle.mutate(r)} data-testid={`button-warranty-toggle-${r.id}`}>{r.approved ? L("سحب الاعتماد", "Unapprove") : L("اعتماد", "Approve")}</Button>
              </div>
            </div>
            <p className="mt-2 whitespace-pre-line" dir="rtl">{r.termsAr}</p>
            <p className="mt-2 whitespace-pre-line text-muted-foreground" dir="ltr">{r.termsEn}</p>
          </div>))}</div>
      )}
    </div>
  );
}
