import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ExternalLink, RefreshCw } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { useI18n } from "@/lib/i18n";
import { useL } from "@/lib/l";
import { adminFetch } from "@/lib/admin-auth";

type MaintenanceStatus = "new" | "in_progress" | "closed";
type MaintenanceRow = { id: number; service: string; manufacturer: string | null; model: string | null; name: string; phone: string; message: string | null; status: MaintenanceStatus; createdAt: string; photos: { id: number; url: string }[] };
type AuditRow = { id: number; adminSlot: string; action: string; resource: string; outcome: string; createdAt: string };
type ErpInfo = { connected: boolean; mode: string; docsUrl: string; version: string; ownership: Record<string, unknown>; liveWritesEnabled: boolean };

const MKEY = ["/api/admin/maintenance"] as const;
const AKEY = ["/api/admin/audit"] as const;
const EKEY = ["/api/admin/erp"] as const;

function Head({ title, lead, onRefresh }: { title: string; lead: string; onRefresh?: () => void }) {
  const L = useL();
  return (
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="font-display text-2xl font-bold">{title}</h1>
        <p className="text-sm text-muted-foreground mt-1 max-w-2xl">{lead}</p>
      </div>
      {onRefresh && <Button variant="outline" size="sm" onClick={onRefresh} data-testid="button-refresh"><RefreshCw className="h-4 w-4 me-2" />{L("تحديث", "Refresh")}</Button>}
    </div>
  );
}

function Failed({ onRetry }: { onRetry: () => void }) {
  const L = useL();
  return (
    <div className="rounded-xl border border-destructive/30 bg-destructive/5 p-5 text-sm" role="alert" data-testid="status-error">
      {L("تعذر تحميل البيانات.", "Could not load data.")}{" "}
      <button className="underline font-medium" onClick={onRetry}>{L("إعادة المحاولة", "Retry")}</button>
    </div>
  );
}

const fmtDate = (s: string, lang: string) => {
  const d = new Date(s);
  return isNaN(d.getTime()) ? s : d.toLocaleString(lang === "ar" ? "ar-SA" : "en-GB");
};

export function AdminMaintenance() {
  const L = useL();
  const { lang } = useI18n();
  const qc = useQueryClient();
  const { toast } = useToast();
  const q = useQuery({ queryKey: MKEY, queryFn: () => adminFetch<MaintenanceRow[]>("/api/admin/maintenance") });
  const m = useMutation({
    mutationFn: ({ id, status }: { id: number; status: MaintenanceStatus }) =>
      adminFetch<MaintenanceRow>(`/api/admin/maintenance/${id}`, { method: "PATCH", body: JSON.stringify({ status }) }),
    onSuccess: (row, vars) => {
      qc.setQueryData<MaintenanceRow[]>(MKEY, (old) => old?.map((r) => (r.id === vars.id ? { ...r, ...(row && typeof row === "object" ? row : {}), status: vars.status } : r)));
      toast({ title: L("تم تحديث الحالة", "Status updated") });
    },
    onError: () => toast({ title: L("تعذر تحديث الحالة", "Could not update status"), variant: "destructive" }),
  });
  const statusLabel = (s: MaintenanceStatus) => ({ new: L("جديد", "New"), in_progress: L("قيد التنفيذ", "In progress"), closed: L("مغلق", "Closed") })[s];
  const serviceLabel = (s: string) => (s === "candela-gentle" ? "Candela Gentle" : s === "lutronic-spectra" ? "Lutronic Spectra" : s);

  return (
    <div className="space-y-6">
      <Head title={L("طلبات الصيانة", "Maintenance requests")} lead={L("الطلبات الواردة من صفحة الصيانة العامة.", "Requests submitted from the public maintenance page.")} onRefresh={() => q.refetch()} />
      {q.isLoading ? <Skeleton className="h-64 rounded-xl" /> : q.isError ? <Failed onRetry={() => q.refetch()} /> : !q.data?.length ? (
        <p className="rounded-xl border border-dashed p-8 text-center text-sm text-muted-foreground" data-testid="status-maintenance-empty">{L("لا توجد طلبات صيانة بعد.", "No maintenance requests yet.")}</p>
      ) : (
        <div className="grid gap-3">
          {q.data.map((r) => (
            <div key={r.id} className="rounded-xl border bg-card p-4 grid gap-3 md:grid-cols-[1fr_auto]" data-testid={`row-maintenance-${r.id}`}>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                  <span className="font-mono" dir="ltr">#{r.id}</span>
                  <span className="rounded-full bg-secondary px-2 py-0.5 font-medium text-primary"><bdi>{r.manufacturer && r.model ? `${r.manufacturer === "candela" ? "CANDELA" : "LUTRONIC"} · ${r.model}` : serviceLabel(r.service)}</bdi></span>
                  <span>{fmtDate(r.createdAt, lang)}</span>
                </div>
                <p className="mt-2 font-semibold">{r.name}</p>
                <p className="text-sm text-muted-foreground break-all" dir="ltr">{r.phone}</p>
                {r.message && <p className="mt-2 text-sm whitespace-pre-line break-words">{r.message}</p>}
                {!!r.photos?.length && <div className="mt-3 flex flex-wrap gap-2" aria-label={L("صور المشكلة", "Issue photographs")}>
                  {r.photos.map((photo, index) => <a key={photo.id} href={photo.url} target="_blank" rel="noopener noreferrer" className="rounded-lg border p-1 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary" aria-label={L(`فتح الصورة ${index + 1} بالحجم الأصلي`, `Open photograph ${index + 1} at original size`)} data-testid={`link-maintenance-photo-${photo.id}`}>
                    <img src={photo.url} alt={L(`الصورة المرفقة ${index + 1}`, `Attached photograph ${index + 1}`)} className="h-24 w-24 rounded-md object-contain" loading="lazy" />
                  </a>)}
                </div>}
              </div>
              <Select value={r.status} onValueChange={(v) => m.mutate({ id: r.id, status: v as MaintenanceStatus })} disabled={m.isPending}>
                <SelectTrigger className="w-full md:w-40" data-testid={`select-maintenance-status-${r.id}`}><SelectValue /></SelectTrigger>
                <SelectContent>
                  {(["new", "in_progress", "closed"] as const).map((s) => <SelectItem key={s} value={s}>{statusLabel(s)}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function AdminAudit() {
  const L = useL();
  const { lang } = useI18n();
  const q = useQuery({ queryKey: AKEY, queryFn: () => adminFetch<AuditRow[]>("/api/admin/audit") });
  return (
    <div className="space-y-6">
      <Head title={L("سجل التدقيق", "Audit log")} lead={L("آخر 200 إجراء إداري مسجل على الخادم. للقراءة فقط.", "The latest 200 admin actions recorded by the server. Read-only.")} onRefresh={() => q.refetch()} />
      {q.isLoading ? <Skeleton className="h-64 rounded-xl" /> : q.isError ? <Failed onRetry={() => q.refetch()} /> : !q.data?.length ? (
        <p className="rounded-xl border border-dashed p-8 text-center text-sm text-muted-foreground" data-testid="status-audit-empty">{L("لا توجد إدخالات بعد.", "No entries yet.")}</p>
      ) : (
        <div className="overflow-x-auto rounded-xl border bg-card">
          <table className="w-full text-sm">
            <thead className="bg-muted/50 text-muted-foreground">
              <tr>{[L("الوقت", "Time"), L("المشرف", "Admin"), L("الإجراء", "Action"), L("المورد", "Resource"), L("النتيجة", "Outcome")].map((h) => <th key={h} className="px-3 py-2 text-start font-medium whitespace-nowrap">{h}</th>)}</tr>
            </thead>
            <tbody>
              {q.data.map((r) => (
                <tr key={r.id} className="border-t" data-testid={`row-audit-${r.id}`}>
                  <td className="px-3 py-2 whitespace-nowrap">{fmtDate(r.createdAt, lang)}</td>
                  <td className="px-3 py-2 font-mono" dir="ltr">{r.adminSlot}</td>
                  <td className="px-3 py-2 font-mono" dir="ltr">{r.action}</td>
                  <td className="px-3 py-2 font-mono break-all" dir="ltr">{r.resource}</td>
                  <td className="px-3 py-2"><span className={`rounded-full px-2 py-0.5 text-xs font-medium ${/success|ok/i.test(r.outcome) ? "bg-secondary text-primary" : "bg-destructive/10 text-destructive"}`}>{r.outcome}</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

export function AdminErp() {
  const L = useL();
  const q = useQuery({ queryKey: EKEY, queryFn: () => adminFetch<ErpInfo>("/api/admin/erp") });
  const d = q.data;
  return (
    <div className="space-y-6">
      <Head title={L("ربط SmartERP", "SmartERP link")} lead={L("حالة الربط كما يبلّغ عنها الخادم. لا توجد إعدادات قابلة للحفظ من هذه الصفحة.", "Integration state as reported by the server. Nothing on this page saves configuration.")} onRefresh={() => q.refetch()} />
      {q.isLoading ? <Skeleton className="h-48 rounded-xl" /> : q.isError || !d ? <Failed onRetry={() => q.refetch()} /> : (
        <div className="grid gap-4 lg:grid-cols-2">
          <div className="rounded-xl border bg-card p-5 space-y-3" data-testid="panel-erp-status">
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
              <dt className="text-muted-foreground">{L("الحالة", "Status")}</dt>
              <dd className={d.connected ? "text-primary font-semibold" : "text-amber-700 font-semibold"}>{d.connected ? L("متصل", "Connected") : L("غير متصل", "Not connected")}</dd>
              <dt className="text-muted-foreground">{L("الوضع", "Mode")}</dt>
              <dd className="font-mono" dir="ltr">{d.mode}</dd>
              <dt className="text-muted-foreground">{L("الإصدار", "Version")}</dt>
              <dd className="font-mono" dir="ltr">{d.version}</dd>
              <dt className="text-muted-foreground">{L("الكتابة المباشرة", "Live writes")}</dt>
              <dd>{d.liveWritesEnabled ? L("مفعلة", "Enabled") : L("معطلة", "Disabled")}</dd>
            </dl>
            {/^https:\/\//.test(d.docsUrl) && (
              <a href={d.docsUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline" data-testid="link-erp-docs">{L("وثائق API", "API docs")}<ExternalLink className="h-3.5 w-3.5" /></a>
            )}
          </div>
          <div className="rounded-xl border bg-card p-5" data-testid="panel-erp-ownership">
            <p className="text-sm font-semibold mb-3">{L("ملكية البيانات", "Data ownership")}</p>
            {Object.keys(d.ownership ?? {}).length === 0 ? (
              <p className="text-sm text-muted-foreground">{L("غير محدد", "Not specified")}</p>
            ) : (
              <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
                {Object.entries(d.ownership).map(([k, v]) => (
                  <div key={k} className="contents">
                    <dt className="font-mono text-muted-foreground" dir="ltr">{k}</dt>
                    <dd className="break-words">{typeof v === "string" || typeof v === "number" || typeof v === "boolean" ? String(v) : JSON.stringify(v)}</dd>
                  </div>
                ))}
              </dl>
            )}
          </div>
        </div>
      )}
      <ErpPreview />
      <ErpOutbox />
    </div>
  );
}

type ErpPreviewResult = { mode: string; sent: false; valid: boolean; idempotencyKey: string; payload: unknown; totals: { lineCount: number; totalMinor: number } | null; errors: { line: number | null; field: string; message: string }[] };
function ErpPreview() {
  const L = useL();
  const [orderId, setOrderId] = useState("");
  const [lines, setLines] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const m = useMutation({
    mutationFn: (body: unknown) => adminFetch<ErpPreviewResult>("/api/admin/erp/preview", { method: "POST", body: JSON.stringify(body) }),
    onError: () => setErr(L("طلب غير صالح أو غير موجود", "Invalid or unknown request")),
  });
  const run = () => {
    setErr(null);
    if (orderId.trim()) return m.mutate({ orderId: Number(orderId) });
    // One line per row: productId, variantId (or -), quantity
    const parsed = lines.split("\n").map(r => r.trim()).filter(Boolean).map(r => r.split(/[\s,]+/));
    if (!parsed.length || parsed.some(p => p.length !== 3)) { setErr(L("كل سطر: رقم المنتج، رقم العبوة أو -، الكمية", "Each row: productId, variantId or -, quantity")); return; }
    m.mutate({ lines: parsed.map(([p, v, q]) => ({ productId: Number(p), variantId: v === "-" ? null : Number(v), quantity: Number(q) })) });
  };
  const r = m.data;
  return (
    <div className="rounded-xl border bg-card p-5 space-y-4" data-testid="panel-erp-preview">
      <div>
        <p className="text-sm font-semibold">{L("معاينة تجريبية للطلب (Dry-run)", "Order dry-run preview")}</p>
        <p className="text-xs text-muted-foreground">{L("تبني الحمولة محليًا فقط. لا يُرسل أي شيء إلى SmartERP ولا يُنشأ أي سجل.", "Builds the payload locally only. Nothing is sent to SmartERP and nothing is stored.")}</p>
      </div>
      <div className="grid gap-3 md:grid-cols-[180px_1fr_auto] items-start">
        <label className="text-xs text-muted-foreground">{L("رقم الطلب", "Order ID")}<input className="mt-1 h-10 w-full rounded-md border bg-background px-3 text-sm" dir="ltr" inputMode="numeric" value={orderId} onChange={e => setOrderId(e.target.value)} data-testid="input-erp-order" /></label>
        <label className="text-xs text-muted-foreground">{L("أو أسطر: المنتج، العبوة أو -، الكمية", "Or lines: product, pack or -, quantity")}<textarea className="mt-1 min-h-20 w-full rounded-md border bg-background p-2 font-mono text-sm" dir="ltr" placeholder="39 1 2" value={lines} onChange={e => setLines(e.target.value)} data-testid="input-erp-lines" /></label>
        <Button className="md:mt-5" disabled={m.isPending} onClick={run} data-testid="button-erp-preview">{L("معاينة", "Preview")}</Button>
      </div>
      {err && <p role="alert" className="text-sm text-destructive">{err}</p>}
      {r && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <span className={`rounded px-2 py-0.5 text-xs font-semibold ${r.valid ? "bg-emerald-100 text-emerald-900" : "bg-amber-100 text-amber-900"}`}>{r.valid ? L("صالح", "Valid") : L("غير صالح", "Invalid")}</span>
            <span className="text-xs text-muted-foreground">{L("لم يُرسل", "Not sent")} · {r.mode}</span>
          </div>
          <div className="text-xs"><span className="text-muted-foreground">Idempotency-Key: </span><code dir="ltr" className="break-all">{r.idempotencyKey}</code></div>
          {r.errors.length > 0 && (
            <table className="w-full text-xs border rounded" data-testid="table-erp-errors">
              <thead className="bg-secondary/50"><tr><th className="p-2 text-start">{L("السطر", "Line")}</th><th className="p-2 text-start">{L("الحقل", "Field")}</th><th className="p-2 text-start">{L("الخطأ", "Error")}</th></tr></thead>
              <tbody>{r.errors.map((e, i) => <tr key={i} className="border-t"><td className="p-2">{e.line ?? "—"}</td><td className="p-2 font-mono" dir="ltr">{e.field}</td><td className="p-2" dir="ltr">{e.message}</td></tr>)}</tbody>
            </table>
          )}
          <pre dir="ltr" className="max-h-80 overflow-auto rounded bg-secondary/40 p-3 text-xs">{JSON.stringify(r.payload, null, 2)}</pre>
        </div>
      )}
    </div>
  );
}

type OutboxJob = { id: number; order_id: number | null; external_id: string; idempotency_key: string; status: string; attempts: number; max_attempts: number;
  next_attempt_at: string | null; last_error: string | null; ack: unknown; reconciled_at: string | null; updated_at: string };
type ReconcileReport = { checked: number; reconciled: number; report: { jobId: number; externalId: string; matched: boolean; mismatches: { field: string; line: number | null }[] }[] };
const OKEY = ["/api/admin/erp/jobs"] as const;
const outboxStatus = (s: string, L: (a: string, e: string) => string) => ({
  pending: L("بانتظار", "Pending"), previewed: L("تمت المعاينة", "Previewed"), blocked: L("محجوب", "Blocked"), failed: L("فشل", "Failed"),
  retryable: L("قابل لإعادة المحاولة", "Retryable"), reconciled: L("مطابق", "Reconciled"),
} as Record<string, string>)[s] ?? s;

/** Development outbox: queue an order snapshot, simulate mocked Smart Life outcomes, and reconcile. Nothing is ever sent. */
function ErpOutbox() {
  const L = useL();
  const { lang } = useI18n();
  const qc = useQueryClient();
  const [orderId, setOrderId] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const q = useQuery({ queryKey: OKEY, queryFn: () => adminFetch<{ jobs: OutboxJob[] }>("/api/admin/erp/jobs") });
  const done = () => qc.invalidateQueries({ queryKey: OKEY });
  const enqueue = useMutation({
    mutationFn: () => adminFetch("/api/admin/erp/outbox", { method: "POST", body: JSON.stringify({ orderId: Number(orderId) }) }),
    onSuccess: () => { setMsg(null); done(); }, onError: () => setMsg(L("رقم طلب غير صالح أو غير موجود", "Invalid or unknown order")),
  });
  const sim = useMutation({
    mutationFn: ({ id, outcome }: { id: number; outcome: string }) => adminFetch(`/api/admin/erp/outbox/${id}/simulate?force=1`, { method: "POST", body: JSON.stringify({ outcome }) }),
    onSuccess: () => { setMsg(null); done(); }, onError: () => setMsg(L("لا يمكن تنفيذ هذه المحاولة في الحالة الحالية", "This attempt is not allowed in the current status")),
  });
  const rec = useMutation({
    mutationFn: () => adminFetch<ReconcileReport>("/api/admin/erp/reconcile", { method: "POST", body: JSON.stringify({ confirm: true }) }),
    onSuccess: () => done(),
  });
  const jobs = (q.data?.jobs ?? []).filter(j => j.order_id != null);
  return (
    <div className="rounded-xl border bg-card p-5 space-y-4" data-testid="panel-erp-outbox">
      <div>
        <p className="text-sm font-semibold">{L("صندوق الإرسال التجريبي (Outbox)", "Dry-run outbox")}</p>
        <p className="text-xs text-muted-foreground">{L("محاكاة فقط: الردود مُصطنعة ومعلّمة SIMULATED. الحالة تبقى «غير متصل» ولا يُرسل شيء إلى SmartERP.", "Simulation only: acknowledgements are mocked and marked SIMULATED. Status stays Not connected and nothing is sent to SmartERP.")}</p>
      </div>
      <div className="flex flex-wrap gap-2 items-end">
        <label className="text-xs text-muted-foreground">{L("رقم الطلب", "Order ID")}<input className="mt-1 h-10 w-40 rounded-md border bg-background px-3 text-sm" dir="ltr" inputMode="numeric" value={orderId} onChange={e => setOrderId(e.target.value)} data-testid="input-outbox-order" /></label>
        <Button variant="outline" disabled={!orderId.trim() || enqueue.isPending} onClick={() => enqueue.mutate()} data-testid="button-outbox-enqueue">{L("إضافة إلى الصندوق", "Add to outbox")}</Button>
        <Button variant="outline" disabled={rec.isPending} onClick={() => rec.mutate()} data-testid="button-outbox-reconcile">{L("تقرير المطابقة", "Reconciliation report")}</Button>
      </div>
      {msg && <p role="alert" className="text-sm text-destructive">{msg}</p>}
      {rec.data && (
        <p className="text-sm" data-testid="text-reconcile-summary">{L(`تم فحص ${rec.data.checked} · مطابق ${rec.data.reconciled}`, `Checked ${rec.data.checked} · reconciled ${rec.data.reconciled}`)}
          {rec.data.report.filter(r => !r.matched).map(r => <span key={r.jobId} className="block text-xs text-destructive" dir="ltr">#{r.jobId}: {r.mismatches.map(m => m.field + (m.line ? `@${m.line}` : "")).join(", ")}</span>)}</p>
      )}
      {q.isLoading ? <Skeleton className="h-24" /> : jobs.length === 0 ? <p className="text-sm text-muted-foreground">{L("لا توجد عناصر في الصندوق.", "The outbox is empty.")}</p> : (
        <div className="overflow-x-auto">
          <table className="w-full text-xs border" data-testid="table-outbox">
            <thead className="bg-secondary/50"><tr>{[L("المعرف", "ID"), L("الطلب", "Order"), L("الحالة", "Status"), L("المحاولات", "Attempts"), L("المحاولة التالية", "Next attempt"), L("آخر خطأ", "Last error"), L("محاكاة", "Simulate")].map(h => <th key={h} className="p-2 text-start">{h}</th>)}</tr></thead>
            <tbody>{jobs.map(j => (
              <tr key={j.id} className="border-t align-top" data-testid={`row-outbox-${j.id}`}>
                <td className="p-2">{j.id}</td>
                <td className="p-2 font-mono" dir="ltr">{j.external_id}</td>
                <td className="p-2">{outboxStatus(j.status, L)}</td>
                <td className="p-2">{j.attempts}/{j.max_attempts}</td>
                <td className="p-2">{j.next_attempt_at ? fmtDate(j.next_attempt_at, lang) : "—"}</td>
                <td className="p-2 max-w-64 break-words" dir="ltr">{j.last_error ?? "—"}</td>
                <td className="p-2"><div className="flex flex-wrap gap-1">
                  {(["ack", "ack_mismatch", "transient_error", "permanent_error"] as const).map(o => (
                    <button key={o} className="rounded border px-2 py-0.5 disabled:opacity-40" disabled={!["previewed", "retryable"].includes(j.status) || sim.isPending}
                      onClick={() => sim.mutate({ id: j.id, outcome: o })} data-testid={`button-sim-${o}-${j.id}`} dir="ltr">{o}</button>
                  ))}
                </div></td>
              </tr>))}</tbody>
          </table>
        </div>
      )}
    </div>
  );
}
