import { useEffect, useRef, useState } from "react";
import { Link, useSearch } from "wouter";
import { useQuery } from "@tanstack/react-query";
import { AlertTriangle, CheckCircle2, ChevronLeft, ChevronRight, Loader2, Send, Wrench } from "lucide-react";
import { useGetMaintenanceConfig, getGetMaintenanceConfigQueryKey, useRequestMaintenance } from "@workspace/api-client-react";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Ticks } from "@/components/store/kit";
import { EquipmentSelector } from "@/components/maintenance/EquipmentSelector";
import { PhotoField, toBase64, type Photo } from "@/components/maintenance/PhotoField";
import { MAKERS, DEEP_LINK, type Maker } from "@/components/maintenance/catalog";
import { useI18n } from "@/lib/i18n";
import { useL, apiBase } from "@/lib/l";

export default function Maintenance() {
  const L = useL();
  const { dir } = useI18n();
  const [maker, setMaker] = useState<Maker | null>(null);
  const [model, setModel] = useState<string | null>(null);
  const [form, setForm] = useState({ name: "", phone: "", message: "" });
  const [photos, setPhotos] = useState<Photo[]>([]);
  const latestPhotos = useRef(photos);
  latestPhotos.current = photos;
  useEffect(() => () => latestPhotos.current.forEach(p => URL.revokeObjectURL(p.url)), []);
  const [photoErr, setPhotoErr] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [preparing, setPreparing] = useState(false);
  const [done, setDone] = useState<{ id: number } | null>(null);
  const formHead = useRef<HTMLHeadingElement>(null);

  const searchString = useSearch();
  useEffect(() => {
    const want = DEEP_LINK[new URLSearchParams(searchString).get("service") ?? ""];
    if (want) { setMaker(want); setModel(null); }
  }, [searchString]);

  const config = useGetMaintenanceConfig({ query: { queryKey: getGetMaintenanceConfigQueryKey(), refetchInterval: 60_000, refetchOnWindowFocus: true, retry: 1 } });
  const enabled = config.data?.submissionEnabled === true;
  const request = useRequestMaintenance();

  const warranty = useQuery({ queryKey: ["/api/warranty"], queryFn: async () => {
    const r = await fetch(`${apiBase}/api/warranty`);
    if (!r.ok) throw new Error(String(r.status));
    return (await r.json()) as { id: number; brand: string; scope: string; termsAr: string; termsEn: string }[];
  } });

  const chooseMaker = (m: Maker) => { if (m !== maker) { setMaker(m); setModel(null); } };
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const goForm = () => {
    formHead.current?.scrollIntoView({ behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" });
    formHead.current?.focus({ preventScroll: true });
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!enabled || request.isPending || preparing || !maker || !model) return;
    const name = form.name.trim(), phone = form.phone.trim(), message = form.message.trim();
    const er: Record<string, string> = {};
    if (name.length < 2) er.name = L("الاسم مطلوب", "Name is required");
    if (phone.replace(/\D/g, "").length < 8) er.phone = L("أدخل رقم جوال صحيحًا (8 أرقام على الأقل)", "Enter a valid mobile number (at least 8 digits)");
    if (message.length > 2000) er.message = L("الحد الأقصى 2000 حرف", "Maximum 2000 characters");
    if (!message && photos.length === 0) er.message = L("اكتب وصفًا للعطل أو أرفق صورة واحدة على الأقل", "Describe the fault or attach at least one photo");
    setErrors(er);
    if (Object.keys(er).length) return;
    setSubmitError(null);
    setPreparing(true);
    let data;
    try { data = await Promise.all(photos.map(async (p) => ({ data: await toBase64(p.file) }))); }
    catch { setPreparing(false); setSubmitError(L("تعذرت قراءة إحدى الصور. استبدلها وحاول مجددًا.", "One photo could not be read. Replace it and try again.")); return; }
    setPreparing(false);
    request.mutate({ data: { manufacturer: maker, model, name, phone, ...(message ? { message } : {}), ...(data.length ? { photos: data } : {}) } }, {
      onSuccess: (r) => {
        if (!Number.isSafeInteger(r.id) || r.id < 1 || r.status !== "new") {
          setSubmitError(L("تعذر التحقق من حفظ الطلب. تواصل معنا قبل إعادة الإرسال.", "Could not verify the saved request. Contact us before submitting again."));
          return;
        }
        setDone({ id: r.id }); photos.forEach((p) => URL.revokeObjectURL(p.url)); setPhotos([]);
      },
      onError: () => setSubmitError(L("لم يُحفظ الطلب. بياناتك وصورك محفوظة هنا، حاول مرة أخرى.", "The request was not saved. Your details and photos are kept here; please try again.")),
    });
  };

  const makerDef = MAKERS.find((m) => m.id === maker);
  const Crumb = dir === "rtl" ? ChevronLeft : ChevronRight;
  const busy = request.isPending || preparing;
  const stepCls = "fm-num grid h-7 w-7 shrink-0 place-items-center rounded-full text-xs";

  return (
    <div>
      <header className="fm-dark">
        <div className="fm-container pb-6 pt-4 md:pb-10 md:pt-7">
          <nav aria-label={L("مسار التنقل", "Breadcrumb")} className="mb-3 text-[13px] text-white/55 md:mb-5">
            <ol className="flex items-center gap-1"><li><Link href="/" className="hover:text-white">{L("الرئيسية", "Home")}</Link></li><li aria-hidden="true"><Crumb className="h-3.5 w-3.5" /></li><li className="text-white/85">{L("الصيانة", "Maintenance")}</li></ol>
          </nav>
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <h1 className="font-display text-[1.6rem] font-bold leading-tight text-white md:text-[2.4rem]">{L("صيانة أجهزة الليزر الطبية", "Medical laser maintenance")}</h1>
              <p className="mt-2 max-w-xl text-sm leading-6 text-white/70 md:text-base">{L("حدّد الشركة المصنعة ثم الطراز بدقة، وأرسل وصف العطل أو صوره.", "Pick the manufacturer, then the exact model, then send a fault description or photos.")}</p>
            </div>
            <p className="inline-flex min-h-[36px] items-center gap-2 rounded-full border border-white/15 px-3 text-xs text-white/85" data-testid="text-maintenance-chosen" aria-live="polite">
              <Wrench className="h-3.5 w-3.5 text-[hsl(var(--brand-mint))]" />
              {makerDef ? <bdi dir="ltr">{makerDef.label}{model ? ` · ${model}` : ""}</bdi> : L("لم يُحدد جهاز بعد", "No system selected yet")}
            </p>
          </div>

          <section aria-labelledby="m-step-1" className="mt-6">
            <h2 id="m-step-1" className="mb-3 flex items-center gap-3 text-[15px] font-semibold text-white"><span className={`${stepCls} bg-[hsl(var(--brand-mint))] text-[hsl(var(--brand-deep))]`}>1</span>{L("الشركة المصنعة ثم الطراز", "Manufacturer, then model")}</h2>
            <fieldset disabled={busy || !!done} className="min-w-0">
              <legend className="sr-only">{L("اختيار الجهاز", "Equipment selection")}</legend>
              <EquipmentSelector maker={maker} model={model} onMaker={chooseMaker} onModel={setModel} />
            </fieldset>
            {model && !done && (
              <button type="button" onClick={goForm} className="fm-btn fm-btn-light mt-4 min-h-[44px] w-full sm:w-auto" data-testid="button-maintenance-continue">
                {L("متابعة إلى بيانات العطل", "Continue to fault details")}<Crumb className="h-4 w-4" />
              </button>
            )}
          </section>
        </div>
        <Ticks light className="opacity-50" />
      </header>

      <div className="fm-container grid gap-6 py-6 md:py-10 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,0.6fr)] lg:gap-10">
        <section className="rounded-2xl border bg-white p-4 sm:p-6 md:p-7" aria-labelledby="m-step-2">
          <h2 id="m-step-2" ref={formHead} tabIndex={-1} className="flex items-center gap-3 text-[15px] font-semibold outline-none focus-visible:ring-2 focus-visible:ring-[hsl(var(--ring))] rounded-md">
            <span className={`${stepCls} bg-[hsl(var(--brand-deep))] text-white`}>2</span>{L("بيانات العطل", "Fault report")}
          </h2>
          {model && <p className="mt-3 rounded-lg bg-secondary px-3 py-2 text-sm font-semibold text-primary" data-testid="text-maintenance-form-chosen"><bdi dir="ltr">{makerDef?.label} · {model}</bdi></p>}

          {!enabled && (
            <p role="status" className="mt-4 flex gap-2 rounded-xl border border-[hsl(var(--signal)/.35)] bg-[hsl(var(--signal)/.08)] p-3 text-sm leading-6" data-testid="text-maintenance-unavailable">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[hsl(var(--signal))]" />
              {config.isLoading ? L("جارٍ التحقق من حالة استقبال الطلبات…", "Checking whether requests can be received…")
                : config.isError ? L("تعذر التحقق من استقبال الطلبات. أعد المحاولة عند عودة الاتصال.", "Could not check request availability. Please retry when the connection is restored.")
                : L("تحديث نموذج الخدمة بانتظار موافقة المالك، ولا يمكن حفظ الطلبات بعد. يمكنك تعبئة النموذج الآن وسيُفعّل الإرسال تلقائيًا عند الموافقة.", "The service form update awaits owner approval; requests cannot be saved yet. You can fill in the form now and sending will enable automatically once approved.")}
            </p>
          )}

          {!model ? (
            <div className="mt-4 rounded-xl border border-dashed bg-[hsl(var(--plate))] p-6 text-center text-sm text-muted-foreground">
              {maker ? L("اختر الطراز الدقيق لجهازك للمتابعة.", "Select your exact model to continue.") : L("اختر الشركة المصنعة ثم الطراز أعلاه.", "Choose the manufacturer and then the model above.")}
            </div>
          ) : done ? (
            <div className="fm-rise py-8 text-center" role="status" data-testid="status-maintenance-success">
              <CheckCircle2 className="mx-auto h-12 w-12 text-primary" />
              <p className="mt-4 font-display text-xl font-bold">{L("تم حفظ طلب الصيانة", "Maintenance request saved")}</p>
              <p className="mt-2 text-sm text-muted-foreground">{L("رقم الطلب", "Request number")}: <span className="fm-num" dir="ltr">#{done.id}</span></p>
              <p className="mt-1 text-sm text-muted-foreground"><bdi dir="ltr">{makerDef?.label} {model}</bdi></p>
              <p className="mt-1 text-sm text-muted-foreground">{L("سيتواصل معك فريقنا الفني.", "Our technical team will contact you.")}</p>
              <button type="button" className="fm-btn fm-btn-outline mt-6" onClick={() => { setDone(null); setForm({ name: "", phone: "", message: "" }); setErrors({}); }} data-testid="button-maintenance-new">{L("طلب جديد", "New request")}</button>
            </div>
          ) : (
            <form onSubmit={submit} className="mt-4 space-y-4" noValidate>
              <fieldset disabled={busy} className="min-w-0 space-y-4">
              <legend className="sr-only">{L("بيانات الطلب", "Request details")}</legend>
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="m-name">{L("الاسم", "Name")} *</Label>
                  <Input id="m-name" autoComplete="name" required value={form.name} onChange={set("name")} maxLength={120} aria-invalid={!!errors.name} aria-describedby={errors.name ? "m-name-err" : undefined} data-testid="input-maintenance-name" className="h-12 text-base" />
                  {errors.name && <p id="m-name-err" className="text-xs text-destructive">{errors.name}</p>}
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="m-phone">{L("رقم الجوال", "Mobile number")} *</Label>
                  <Input id="m-phone" type="tel" inputMode="tel" autoComplete="tel" dir="ltr" required value={form.phone} onChange={set("phone")} maxLength={30} aria-invalid={!!errors.phone} aria-describedby={errors.phone ? "m-phone-err" : undefined} data-testid="input-maintenance-phone" className="h-12 text-base" />
                  {errors.phone && <p id="m-phone-err" className="text-xs text-destructive">{errors.phone}</p>}
                </div>
              </div>
              <div className="space-y-1.5">
                <div className="flex items-baseline justify-between gap-2">
                  <Label htmlFor="m-message">{L("وصف العطل", "Fault description")} <span className="font-normal text-muted-foreground">({L("اختياري مع الصور", "optional with photos")})</span></Label>
                  <span className="fm-num text-[11px] text-muted-foreground" dir="ltr">{form.message.length}/2000</span>
                </div>
                <Textarea id="m-message" rows={4} maxLength={2000} value={form.message} onChange={set("message")} aria-invalid={!!errors.message} aria-describedby={errors.message ? "m-message-err" : undefined} data-testid="input-maintenance-message" className="text-base"
                  placeholder={L("ما الذي يحدث، رسالة الخطأ إن وجدت، ومتى بدأ", "What happens, any error code, and since when")} />
                {errors.message && <p id="m-message-err" className="text-xs text-destructive">{errors.message}</p>}
              </div>
              <PhotoField photos={photos} setPhotos={setPhotos} error={photoErr} setError={setPhotoErr} disabled={busy} />
              </fieldset>
              {submitError && <p role="alert" className="rounded-xl bg-destructive/10 p-3 text-sm text-destructive" data-testid="text-maintenance-error">{submitError}</p>}
              <button type="submit" className="fm-btn fm-btn-primary h-12 w-full text-base" disabled={!enabled || busy} data-testid="button-maintenance-submit">
                {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4 rtl:-scale-x-100" />}{L("إرسال بلاغ العطل", "Send fault report")}
              </button>
              <p className="text-center text-xs text-muted-foreground">{L("لا يتم تأكيد أي موعد قبل تواصل الفريق الفني معك.", "No appointment is confirmed until our technical team contacts you.")}</p>
            </form>
          )}
        </section>

        <aside className="space-y-4">
          <div className="rounded-2xl bg-[hsl(var(--plate))] p-4 text-[13px] leading-6 text-muted-foreground md:p-5" data-testid="text-warranty">
            <p className="mb-1.5 font-semibold text-foreground">{L("الضمان", "Warranty")}</p>
            {warranty.data && warranty.data.length > 0
              ? warranty.data.map((w) => <p key={w.id} className="whitespace-pre-line"><span className="font-semibold text-foreground">{w.brand} · {w.scope}: </span>{L(w.termsAr, w.termsEn)}</p>)
              : <p>{L("تواصل مع شركة مستقبل الطب لتأكيد تغطية الضمان.", "Contact Future Med Company to confirm warranty coverage.")}</p>}
          </div>
          <div className="rounded-2xl border bg-white p-4 text-[13px] leading-6 md:p-5">
            <p className="mb-1.5 font-semibold"><bdi dir="ltr">Lutronic Clarity II</bdi></p>
            <p className="text-muted-foreground">{L("خدمة صيانة Clarity II قادمة قريبًا ولا يمكن اختيارها حاليًا.", "Clarity II maintenance is coming soon and cannot be selected yet.")}</p>
          </div>
        </aside>
      </div>
    </div>
  );
}
