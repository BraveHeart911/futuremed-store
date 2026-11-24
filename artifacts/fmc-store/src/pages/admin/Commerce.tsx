import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/hooks/use-toast";
import { useL } from "@/lib/l";
import { adminFetch } from "@/lib/admin-auth";
import { formatSAR } from "@/lib/format";

function Head({ title, lead, onRefresh }: { title: string; lead: string; onRefresh?: () => void }) {
  const L = useL();
  return (
    <div className="flex flex-wrap items-end justify-between gap-3 mb-6">
      <div>
        <h1 className="font-display text-2xl font-bold">{title}</h1>
        <p className="text-sm text-muted-foreground mt-1 max-w-2xl">{lead}</p>
      </div>
      {onRefresh && <Button variant="outline" size="sm" onClick={onRefresh}><RefreshCw className="h-4 w-4 me-2" />{L("تحديث", "Refresh")}</Button>}
    </div>
  );
}
function Loadable<T>({ q, children }: { q: { isLoading: boolean; isError: boolean; data?: T; refetch: () => void }; children: (d: T) => React.ReactNode }) {
  const L = useL();
  if (q.isLoading) return <Skeleton className="h-40 w-full rounded-xl" />;
  if (q.isError || !q.data) return <div role="alert" className="rounded-xl border border-destructive/30 bg-destructive/5 p-5 text-sm">{L("تعذر تحميل البيانات.", "Could not load data.")} <button className="underline" onClick={() => q.refetch()}>{L("إعادة المحاولة", "Retry")}</button></div>;
  return <>{children(q.data)}</>;
}
const Table = ({ head, rows, empty }: { head: string[]; rows: React.ReactNode[][]; empty: string }) => (
  <div className="overflow-x-auto rounded-xl border bg-card">
    <table className="w-full text-sm">
      <thead className="bg-secondary/50 text-start"><tr>{head.map(h => <th key={h} className="p-3 text-start font-semibold whitespace-nowrap">{h}</th>)}</tr></thead>
      <tbody>{rows.length === 0
        ? <tr><td colSpan={head.length} className="p-6 text-center text-muted-foreground">{empty}</td></tr>
        : rows.map((r, i) => <tr key={i} className="border-t align-top">{r.map((c, j) => <td key={j} className="p-3">{c}</td>)}</tr>)}</tbody>
    </table>
  </div>
);

// ------------------------------------------------------------ catalog review
type ReviewVariant = { id: number; packLabel: string; packQuantity: number | null; barcode: string | null; price: number | null; currency: string | null; vatRate: number | null; salesUnit: string | null; priceTaxInclusion: string; availableForSale: boolean | null; sourceRow: number | null; mappingStatus: string | null };
type ReviewMapping = { id: number; mappingKey: string; productId: number | null; sourceRow: number | null; sourceBarcode: string | null; sourceName: string | null; sourcePrice: number | null; sourceCurrency: string | null; sourceUnit: string | null; sourceVatRate: number | null; mappingStatus: string; note: string | null };
type ReviewRow = { id: number; nameEn: string; nameAr: string; status: string; category: string; mediaCount: number; missingFields: string[]; identityReview: string | null; priceTaxInclusion: string; variants: ReviewVariant[]; mappings: ReviewMapping[] };
type Review = { products: ReviewRow[]; excluded: ReviewMapping[] };
const Mono = ({ v }: { v: string | number | null | undefined }) => <span dir="ltr" className="font-mono">{v ?? "—"}</span>;
function MappingBadge({ status }: { status: string }) {
  const L = useL();
  const map: Record<string, [string, string, string]> = {
    APPLIED: ["مطبّق", "Applied", "bg-emerald-100 text-emerald-900"],
    NEEDS_OWNER_CONFIRMATION: ["بانتظار تأكيد المالك", "Needs owner confirmation", "bg-amber-100 text-amber-900"],
    NO_MATCH_AWAITING_SOURCE_ITEM: ["لا تطابق", "No match", "bg-slate-200 text-slate-800"],
    EXCLUDED: ["مستبعد", "Excluded", "bg-slate-200 text-slate-800"],
  };
  const [ar, en, cls] = map[status] ?? [status, status, "bg-secondary"];
  return <span className={`rounded px-1.5 py-0.5 text-xs font-medium ${cls}`}>{L(ar, en)}</span>;
}
export function AdminCatalogReview() {
  const L = useL();
  const q = useQuery({ queryKey: ["/api/admin/catalog-review"], queryFn: () => adminFetch<Review>("/api/admin/catalog-review") });
  const vatTxt = (r: number | null) => (r == null ? "—" : `${r}%`);
  return (
    <div>
      <Head title={L("مراجعة الكتالوج", "Catalog review")} lead={L("الحقول غير المعروفة تبقى فارغة حتى يدخلها المشرف. لا يُنشر منتج ناقص. بيانات المصدر للعرض فقط ولا تظهر للعامة.", "Unknown fields stay empty until an admin enters them. Incomplete products cannot be published. Source data is read-only and never public.")} onRefresh={() => q.refetch()} />
      <Loadable q={q}>{d => (
        <div className="space-y-6">
          <Table head={["#", L("المنتج", "Product"), L("الفئة", "Category"), L("الحالة", "Status"), L("الصور", "Images"), L("بيانات ناقصة", "Missing data")]}
            empty={L("لا منتجات", "No products")}
            rows={d.products.map(r => [r.id, <div className="min-w-64">
                <div className="font-medium">{r.nameEn}</div><div className="text-muted-foreground" dir="rtl">{r.nameAr}</div>
                {r.identityReview && <div className="mt-1 text-xs text-amber-700">{r.identityReview}</div>}
                {r.variants.length > 0 && (
                  <table className="mt-2 w-full text-xs" data-testid={`table-variants-${r.id}`}>
                    <thead className="text-muted-foreground"><tr>{[L("العبوة", "Pack"), L("الباركود", "Barcode"), L("السعر", "Price"), L("الضريبة", "VAT"), L("الوحدة", "Unit"), L("صف المصدر", "Source row"), L("قابلة للبيع", "Saleable")].map(h => <th key={h} className="pe-2 text-start font-medium">{h}</th>)}</tr></thead>
                    <tbody>{r.variants.map(v => <tr key={v.id} className="border-t">
                      <td className="pe-2">{v.packLabel}{v.packQuantity != null && <span className="text-muted-foreground"> ({v.packQuantity})</span>}</td>
                      <td className="pe-2"><Mono v={v.barcode} /></td>
                      <td className="pe-2">{v.price == null ? "—" : formatSAR(v.price)}</td>
                      <td className="pe-2"><Mono v={vatTxt(v.vatRate)} /></td>
                      <td className="pe-2">{v.salesUnit ?? "—"}</td>
                      <td className="pe-2"><Mono v={v.sourceRow} /></td>
                      <td>{v.availableForSale == null ? <span className="text-amber-700">{L("غير معروف", "Unknown")}</span> : v.availableForSale ? L("نعم", "Yes") : L("لا", "No")}</td>
                    </tr>)}</tbody>
                  </table>
                )}
                {r.mappings.map(m => (
                  <div key={m.id} className="mt-2 rounded border bg-secondary/30 p-2 text-xs" data-testid={`mapping-${m.id}`}>
                    <div className="flex flex-wrap items-center gap-2"><MappingBadge status={m.mappingStatus} />
                      {m.mappingStatus === "NO_MATCH_AWAITING_SOURCE_ITEM"
                        ? <span>{L("لا يوجد صنف مطابق في المصدر — الحقول التجارية فارغة", "No source item — commercial fields stay empty")}</span>
                        : <span>{L("صف", "Row")} <Mono v={m.sourceRow} /> · <Mono v={m.sourceBarcode} /> · {m.sourcePrice == null ? "—" : formatSAR(m.sourcePrice)} · {L("ضريبة", "VAT")} <Mono v={vatTxt(m.sourceVatRate)} /> · {m.sourceUnit ?? "—"}</span>}
                    </div>
                    {m.sourceName && <div className="mt-1" dir="ltr">{m.sourceName}</div>}
                    {m.note && <div className="mt-1 text-muted-foreground">{m.note}</div>}
                  </div>
                ))}
              </div>,
              r.category, r.status, r.mediaCount, <div className="flex flex-wrap gap-1">{r.missingFields.map(f => <span key={f} className="rounded bg-amber-100 px-1.5 py-0.5 text-xs text-amber-900">{f}</span>)}</div>])} />
          <div>
            <h2 className="font-semibold mb-2">{L("صفوف مستبعدة من المصدر", "Excluded source rows")}</h2>
            <Table head={[L("صف المصدر", "Source row"), L("الباركود", "Barcode"), L("الاسم في المصدر", "Source name"), L("الحالة", "Status"), L("السبب", "Reason")]} empty="—"
              rows={d.excluded.map(m => [<Mono v={m.sourceRow} />, <Mono v={m.sourceBarcode} />, <span dir="ltr">{m.sourceName}</span>, <MappingBadge status={m.mappingStatus} />, <span className="text-xs">{m.note}</span>])} />
          </div>
        </div>
      )}</Loadable>
    </div>
  );
}

// ------------------------------------------------------------ compatibility
type CompatRow = { productId: number; productName: string; modelId: number; model: string; manufacturer: string; state: string; evidence: string | null };
export function AdminCompatibility() {
  const L = useL();
  const { toast } = useToast();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["/api/admin/compatibility"], queryFn: () => adminFetch<CompatRow[]>("/api/admin/compatibility") });
  const [evidence, setEvidence] = useState<Record<string, string>>({});
  const m = useMutation({
    mutationFn: (v: { productId: number; modelId: number; state: string; evidence: string }) =>
      adminFetch(`/api/admin/compatibility/${v.productId}/${v.modelId}`, { method: "PATCH", body: JSON.stringify({ state: v.state, evidence: v.evidence }) }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["/api/admin/compatibility"] }); toast({ title: L("تم الحفظ", "Saved") }); },
    onError: () => toast({ title: L("أدخل الدليل أولًا", "Enter evidence first"), variant: "destructive" }),
  });
  return (
    <div>
      <Head title={L("التوافق", "Compatibility")} lead={L("التوافق المعتمد فقط يظهر في فلاتر المتجر. الروابط الحالية مستنتجة من أسماء المنتجات وتحتاج مراجعة.", "Only verified compatibility appears in public filters. Current links are derived from product names and need review.")} onRefresh={() => q.refetch()} />
      <Loadable q={q}>{rows => (
        <Table head={[L("المنتج", "Product"), L("الجهاز", "Device"), L("الحالة", "State"), L("الدليل", "Evidence"), ""]} empty={L("لا روابط", "No relations")}
          rows={rows.map(r => {
            const k = `${r.productId}-${r.modelId}`;
            return [r.productName, `${r.manufacturer} ${r.model}`, r.state,
              <Input className="min-w-56" value={evidence[k] ?? r.evidence ?? ""} onChange={e => setEvidence({ ...evidence, [k]: e.target.value })} />,
              <div className="flex gap-2">
                <Button size="sm" disabled={m.isPending} onClick={() => m.mutate({ productId: r.productId, modelId: r.modelId, state: "verified", evidence: evidence[k] ?? "" })}>{L("اعتماد", "Verify")}</Button>
                <Button size="sm" variant="outline" disabled={m.isPending} onClick={() => m.mutate({ productId: r.productId, modelId: r.modelId, state: "needs-review", evidence: evidence[k] ?? r.evidence ?? "" })}>{L("مراجعة", "Review")}</Button>
              </div>];
          })} />
      )}</Loadable>
    </div>
  );
}

// ------------------------------------------------------------ customers
type Customers = { customerAuthConfigured: boolean; customers: { id: number; name: string; status: string; users: number; addresses: number; orders: number; walletSar: number }[] };
export function AdminCustomers() {
  const L = useL();
  const q = useQuery({ queryKey: ["/api/admin/customers"], queryFn: () => adminFetch<Customers>("/api/admin/customers") });
  return (
    <div>
      <Head title={L("العملاء", "Customers")} lead={L("حسابات الشركات منفصلة عن حسابي الإدارة.", "Company accounts are separate from the two admin accounts.")} onRefresh={() => q.refetch()} />
      <Loadable q={q}>{d => (<>
        {!d.customerAuthConfigured && <p className="mb-4 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">{L("لم يُضبط مزوّد التحقق للعملاء؛ الشراء كضيف متاح.", "Customer verification provider is not configured; guest checkout remains available.")}</p>}
        <Table head={["#", L("الشركة", "Company"), L("المستخدمون", "Users"), L("العناوين", "Addresses"), L("الطلبات", "Orders"), L("المحفظة", "Wallet")]} empty={L("لا عملاء بعد", "No customers yet")}
          rows={d.customers.map(c => [c.id, c.name, c.users, c.addresses, c.orders, formatSAR(c.walletSar)])} />
      </>)}</Loadable>
    </div>
  );
}

// ------------------------------------------------------------ promotions
type Coupon = { id: number; code: string; campaign_name: string; kind: string; value: number; active: boolean; starts_at: string | null; ends_at: string | null; redemptions: number; discount_given: number; stackable: boolean };
export function AdminPromotions() {
  const L = useL();
  const { toast } = useToast();
  const qc = useQueryClient();
  const key = ["/api/admin/coupons"];
  const q = useQuery({ queryKey: key, queryFn: () => adminFetch<Coupon[]>("/api/admin/coupons") });
  const [form, setForm] = useState({ code: "", campaignName: "", kind: "percent", value: "", startsAt: "", endsAt: "", usageLimit: "", minOrderSar: "", stackable: false });
  const create = useMutation({
    mutationFn: () => adminFetch("/api/admin/coupons", { method: "POST", body: JSON.stringify({
      code: form.code, campaignName: form.campaignName, kind: form.kind, value: Number(form.value), stackable: form.stackable,
      startsAt: form.startsAt ? new Date(form.startsAt).toISOString() : null, endsAt: form.endsAt ? new Date(form.endsAt).toISOString() : null,
      usageLimit: form.usageLimit ? Number(form.usageLimit) : null, minOrderSar: form.minOrderSar ? Number(form.minOrderSar) : null,
    }) }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: key }); toast({ title: L("أُنشئت القسيمة غير مفعّلة", "Coupon created (inactive)") }); },
    onError: () => toast({ title: L("بيانات غير صالحة أو رمز مكرر", "Invalid data or duplicate code"), variant: "destructive" }),
  });
  const toggle = useMutation({
    mutationFn: (c: Coupon) => adminFetch(`/api/admin/coupons/${c.id}/active`, { method: "PATCH", body: JSON.stringify({ active: !c.active }) }),
    onSuccess: () => qc.invalidateQueries({ queryKey: key }),
  });
  const [editing, setEditing] = useState<{ id: number; campaignName: string; value: string; startsAt: string; endsAt: string } | null>(null);
  const refreshAll = () => { qc.invalidateQueries({ queryKey: key }); qc.invalidateQueries({ queryKey: ["/api/admin/coupons/report"] }); };
  const edit = useMutation({
    mutationFn: () => adminFetch(`/api/admin/coupons/${editing!.id}`, { method: "PATCH", body: JSON.stringify({
      campaignName: editing!.campaignName, value: Number(editing!.value),
      startsAt: editing!.startsAt ? new Date(editing!.startsAt).toISOString() : null, endsAt: editing!.endsAt ? new Date(editing!.endsAt).toISOString() : null,
    }) }),
    onSuccess: () => { refreshAll(); setEditing(null); toast({ title: L("تم الحفظ", "Saved") }); },
    onError: () => toast({ title: L("بيانات غير صالحة", "Invalid data"), variant: "destructive" }),
  });
  const archive = useMutation({
    mutationFn: (id: number) => adminFetch(`/api/admin/coupons/${id}/archive`, { method: "POST" }),
    onSuccess: () => { refreshAll(); toast({ title: L("أُرشفت القسيمة", "Coupon archived") }); },
  });
  const f = (k: keyof typeof form) => ({ value: String(form[k]), onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setForm({ ...form, [k]: e.target.value }) });
  return (
    <div>
      <Head title={L("العروض والقسائم", "Promotions & coupons")} lead={L("تُنشأ القسائم غير مفعّلة، ويُتحقق منها في الخادم عند الدفع، ويُحفظ الخصم في الطلب.", "Coupons are created inactive, validated server-side at checkout, and snapshotted into the order.")} onRefresh={() => q.refetch()} />
      <form className="mb-6 grid gap-3 rounded-xl border bg-card p-4 sm:grid-cols-2 lg:grid-cols-4" onSubmit={e => { e.preventDefault(); create.mutate(); }}>
        <Input placeholder={L("الرمز", "Code")} {...f("code")} required />
        <Input placeholder={L("اسم الحملة", "Campaign name")} {...f("campaignName")} required />
        <select className="h-10 rounded-md border bg-background px-3" {...f("kind")}><option value="percent">%</option><option value="fixed">SAR</option></select>
        <Input type="number" min="0.01" step="0.01" placeholder={L("القيمة", "Value")} {...f("value")} required />
        <label className="text-xs text-muted-foreground">{L("البداية", "Starts")}<Input type="datetime-local" {...f("startsAt")} /></label>
        <label className="text-xs text-muted-foreground">{L("النهاية", "Ends")}<Input type="datetime-local" {...f("endsAt")} /></label>
        <Input type="number" min="1" placeholder={L("حد الاستخدام", "Usage limit")} {...f("usageLimit")} />
        <Input type="number" min="1" placeholder={L("حد أدنى للطلب", "Minimum order")} {...f("minOrderSar")} />
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={form.stackable} onChange={e => setForm({ ...form, stackable: e.target.checked })} />{L("قابلة للجمع", "Stackable")}</label>
        <Button type="submit" disabled={create.isPending}>{L("إنشاء", "Create")}</Button>
      </form>
      <Loadable q={q}>{rows => (
        <Table head={[L("الرمز", "Code"), L("الحملة", "Campaign"), L("القيمة", "Value"), L("الفترة", "Window"), L("الاستخدام", "Redemptions"), L("الحالة", "Status"), ""]} empty={L("لا قسائم", "No coupons")}
          rows={rows.map(c => editing?.id === c.id ? [
            <span dir="ltr" className="font-mono">{c.code}</span>,
            <Input value={editing.campaignName} onChange={e => setEditing({ ...editing, campaignName: e.target.value })} />,
            <Input type="number" min="0.01" step="0.01" className="w-28" value={editing.value} onChange={e => setEditing({ ...editing, value: e.target.value })} />,
            <div className="flex flex-col gap-1"><Input type="datetime-local" value={editing.startsAt} onChange={e => setEditing({ ...editing, startsAt: e.target.value })} /><Input type="datetime-local" value={editing.endsAt} onChange={e => setEditing({ ...editing, endsAt: e.target.value })} /></div>,
            <span>{c.redemptions}</span>, "",
            <div className="flex gap-2"><Button size="sm" disabled={edit.isPending} onClick={() => edit.mutate()}>{L("حفظ", "Save")}</Button><Button size="sm" variant="outline" onClick={() => setEditing(null)}>{L("إلغاء", "Cancel")}</Button></div>,
          ] : [<span dir="ltr" className="font-mono">{c.code}</span>, c.campaign_name, c.kind === "percent" ? `${c.value}%` : formatSAR(c.value),
            <span className="text-xs" dir="ltr">{c.starts_at?.slice(0, 16) ?? "—"} → {c.ends_at?.slice(0, 16) ?? "—"}</span>,
            <span>{c.redemptions} · {formatSAR(c.discount_given)}</span>,
            <Button size="sm" variant={c.active ? "default" : "outline"} onClick={() => toggle.mutate(c)}>{c.active ? L("مفعّلة", "Active") : L("غير مفعّلة", "Inactive")}</Button>,
            <div className="flex gap-2">
              <Button size="sm" variant="outline" data-testid={`button-edit-coupon-${c.id}`} onClick={() => setEditing({ id: c.id, campaignName: c.campaign_name, value: String(c.value), startsAt: c.starts_at?.slice(0, 16) ?? "", endsAt: c.ends_at?.slice(0, 16) ?? "" })}>{L("تعديل", "Edit")}</Button>
              <Button size="sm" variant="outline" data-testid={`button-archive-coupon-${c.id}`} disabled={archive.isPending} onClick={() => { if (window.confirm(L("أرشفة القسيمة؟ تبقى سجلات الاستخدام كما هي ولا يمكن تفعيلها لاحقًا.", "Archive this coupon? Redemption history is kept and it cannot be reactivated."))) archive.mutate(c.id); }}>{L("أرشفة", "Archive")}</Button>
            </div>])} />
      )}</Loadable>
      <CouponReport />
    </div>
  );
}

type CouponReportData = { from: string | null; to: string | null; rows: { id: number; code: string; campaignName: string; active: boolean; archivedAt: string | null; redemptions: number; qualifyingOrders: number; totalDiscount: number; qualifyingDiscount: number }[] };
function CouponReport() {
  const L = useL();
  const [range, setRange] = useState({ from: "", to: "" });
  const qs = new URLSearchParams(Object.entries(range).filter(([, v]) => v)).toString();
  const q = useQuery({ queryKey: ["/api/admin/coupons/report", qs], queryFn: () => adminFetch<CouponReportData>(`/api/admin/coupons/report${qs ? `?${qs}` : ""}`) });
  return (
    <div className="mt-8" data-testid="panel-coupon-report">
      <div className="flex flex-wrap items-end justify-between gap-3 mb-3">
        <div><h2 className="font-semibold">{L("تقرير الاستخدام", "Redemption report")}</h2>
          <p className="text-xs text-muted-foreground">{L("الأرقام من لقطات الاستخدام المحفوظة، ولا تتأثر بتعديل القسيمة لاحقًا. المؤهَّل = طلبات مدفوعة وغير ملغاة.", "Figures come from stored redemption snapshots and are not affected by later edits. Qualifying = paid, not cancelled.")}</p></div>
        <div className="flex gap-2">
          <label className="text-xs text-muted-foreground">{L("من", "From")}<Input type="date" value={range.from} onChange={e => setRange({ ...range, from: e.target.value })} /></label>
          <label className="text-xs text-muted-foreground">{L("إلى", "To")}<Input type="date" value={range.to} onChange={e => setRange({ ...range, to: e.target.value })} /></label>
        </div>
      </div>
      <Loadable q={q}>{d => (
        <Table head={[L("الرمز", "Code"), L("الحملة", "Campaign"), L("الحالة", "Status"), L("الاستخدامات", "Redemptions"), L("طلبات مؤهلة", "Qualifying orders"), L("إجمالي الخصم", "Total discount"), L("خصم مؤهل", "Qualifying discount")]} empty={L("لا بيانات", "No data")}
          rows={d.rows.map(r => [<span dir="ltr" className="font-mono">{r.code}</span>, r.campaignName,
            r.archivedAt ? L("مؤرشفة", "Archived") : r.active ? L("مفعّلة", "Active") : L("غير مفعّلة", "Inactive"),
            r.redemptions, r.qualifyingOrders, formatSAR(r.totalDiscount), formatSAR(r.qualifyingDiscount)])} />
      )}</Loadable>
    </div>
  );
}

// ------------------------------------------------------------ referrals / wallet
type Referrals = { settings: { rewardSar: number; thresholdSar: number; enabled: boolean }; referrals: { id: number; referrer: string; referred: string; status: string }[]; ledger: { id: number; companyId: number; kind: string; amount: number; note: string | null; createdAt: string }[] };
export function AdminReferrals() {
  const L = useL();
  const { toast } = useToast();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["/api/admin/referrals"], queryFn: () => adminFetch<Referrals>("/api/admin/referrals") });
  const [draft, setDraft] = useState<{ rewardSar: string; thresholdSar: string } | null>(null);
  const save = useMutation({
    mutationFn: (s: Referrals["settings"]) => adminFetch("/api/admin/referral-settings", { method: "PUT", body: JSON.stringify(s) }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["/api/admin/referrals"] }); setDraft(null); toast({ title: L("تم الحفظ", "Saved") }); },
    onError: () => toast({ title: L("قيم غير صالحة", "Invalid values"), variant: "destructive" }),
  });
  return (
    <div>
      <Head title={L("الإحالات والمحفظة", "Referrals & wallet")} lead={L("المكافأة تُمنح مرة واحدة بعد بلوغ الشركة المُحالة حد الإنفاق المدفوع والمسوّى، وتُعكس عند الاسترجاع. لا سحب نقدي.", "The reward is credited once after the referred company reaches paid, settled spend, and reversed on refund. No cash withdrawal.")} onRefresh={() => q.refetch()} />
      <Loadable q={q}>{d => {
        const v = draft ?? { rewardSar: String(d.settings.rewardSar), thresholdSar: String(d.settings.thresholdSar) };
        return (<div className="space-y-6">
          <form className="grid gap-3 rounded-xl border bg-card p-4 sm:grid-cols-4" onSubmit={e => { e.preventDefault(); save.mutate({ rewardSar: Number(v.rewardSar), thresholdSar: Number(v.thresholdSar), enabled: d.settings.enabled }); }}>
            <label className="text-sm">{L("المكافأة (ريال)", "Reward (SAR)")}<Input type="number" min="1" value={v.rewardSar} onChange={e => setDraft({ ...v, rewardSar: e.target.value })} /></label>
            <label className="text-sm">{L("حد الإنفاق (ريال)", "Qualifying spend (SAR)")}<Input type="number" min="1" value={v.thresholdSar} onChange={e => setDraft({ ...v, thresholdSar: e.target.value })} /></label>
            <p className="text-sm text-muted-foreground self-end">{L("البرنامج متوقف حتى تفعيل تحقق العملاء.", "Programme is off until customer verification is configured.")}</p>
            <Button type="submit" className="self-end" disabled={save.isPending}>{L("حفظ", "Save")}</Button>
          </form>
          <Table head={["#", L("المُحيل", "Referrer"), L("المُحال", "Referred"), L("الحالة", "Status")]} empty={L("لا إحالات", "No referrals")} rows={d.referrals.map(r => [r.id, r.referrer, r.referred, r.status])} />
          <Table head={["#", L("الشركة", "Company"), L("النوع", "Kind"), L("المبلغ", "Amount"), L("ملاحظة", "Note")]} empty={L("لا قيود", "No ledger entries")} rows={d.ledger.map(l => [l.id, l.companyId, l.kind, formatSAR(l.amount), l.note ?? ""])} />
        </div>);
      }}</Loadable>
    </div>
  );
}

// ------------------------------------------------------------ analytics
type Analytics = { overview: Record<string, number>; events: { name: string; count: number }[]; devices: { device: string; sessions: number }[]; sources: { source: string; sessions: number }[]; products: { productId: number; views: number }[]; settings: { retentionDays: number } };
export function AdminAnalytics() {
  const L = useL();
  const q = useQuery({ queryKey: ["/api/admin/analytics"], queryFn: () => adminFetch<Analytics>("/api/admin/analytics") });
  return (
    <div>
      <Head title={L("التحليلات", "Analytics")} lead={L("أحداث مجمعة بموافقة الزائر فقط، بلا عناوين IP أو نصوص بحث أو بيانات شخصية. منفصلة عن سجل الأمان.", "Aggregated, consent-based events only: no IP addresses, search text or personal data. Separate from the security audit log.")} onRefresh={() => q.refetch()} />
      <Loadable q={q}>{d => {
        const o = d.overview;
        const abandon = o.cartSessions ? Math.round(100 * (1 - (o.checkoutCompletes ?? 0) / o.cartSessions)) : 0;
        return (<div className="space-y-6">
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            {[[L("الجلسات", "Sessions"), o.sessions], [L("الزوار", "Visitors"), o.visitors], [L("زوار عائدون", "Returning"), o.returningVisitors], [L("ترك السلة", "Cart abandonment"), `${abandon}%`]].map(([k, v]) =>
              <div key={String(k)} className="rounded-xl border bg-card p-4"><div className="text-xs text-muted-foreground">{k}</div><div className="mt-1 text-2xl font-bold" dir="ltr">{v ?? 0}</div></div>)}
          </div>
          <div className="grid gap-4 lg:grid-cols-3">
            <Table head={[L("الحدث", "Event"), L("العدد", "Count")]} empty="—" rows={d.events.map(e => [e.name, e.count])} />
            <Table head={[L("المصدر", "Source"), L("الجلسات", "Sessions")]} empty="—" rows={d.sources.map(e => [e.source, e.sessions])} />
            <Table head={[L("الجهاز", "Device"), L("الجلسات", "Sessions")]} empty="—" rows={d.devices.map(e => [e.device, e.sessions])} />
          </div>
          <p className="text-xs text-muted-foreground">{L(`مدة الاحتفاظ: ${d.settings.retentionDays} يومًا. المنطقة الجغرافية غير متاحة لأننا لا نخزن عناوين IP.`, `Retention: ${d.settings.retentionDays} days. Region is unavailable because IP addresses are not stored.`)}</p>
        </div>);
      }}</Loadable>
    </div>
  );
}
