import { useEffect, useRef, useState } from "react";
import { Link, useSearch } from "wouter";
import { useQuery } from "@tanstack/react-query";
import { CheckCircle2, ChevronLeft, ChevronRight, Loader2, Wrench, Send } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Ticks } from "@/components/store/kit";
import { FilmPlayer } from "@/components/store/FilmPlayer";
import { SystemCard } from "@/components/home/MaintenanceShowcase";
import { useMaintenanceSystems } from "@/components/store/MaintenancePanel";
import { useI18n } from "@/lib/i18n";
import { useL, apiBase } from "@/lib/l";

type Service = "candela-gentle" | "lutronic-spectra";

export default function Maintenance() {
  const L = useL();
  const [service, setService] = useState<Service | null>(null);
  const [form, setForm] = useState({ name: "", email: "", phone: "", message: "" });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [pending, setPending] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [done, setDone] = useState<{ id: number } | null>(null);
  const { dir, lang } = useI18n();
  const formRef = useRef<HTMLDivElement>(null);
  const systems = useMaintenanceSystems();
  // Deep link from the home page (?service=candela-gentle). Only bookable services can be preselected.
  const searchString = useSearch();
  useEffect(() => {
    const want = new URLSearchParams(searchString).get("service");
    const match = systems.find((x) => x.service && x.service === want);
    if (match?.service) setService(match.service);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchString]);

  // Only Admin-approved warranty text is ever shown; with none approved, a neutral contact notice appears instead.
  const warranty = useQuery({ queryKey: ["/api/warranty"], queryFn: async () => {
    const r = await fetch(`${apiBase}/api/warranty`);
    if (!r.ok) throw new Error(String(r.status));
    return (await r.json()) as { id: number; brand: string; scope: string; termsAr: string; termsEn: string }[];
  } });

  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const er: Record<string, string> = {};
    if (!service) er.service = L("اختر الجهاز", "Choose a system");
    if (form.name.trim().length < 2) er.name = L("الاسم مطلوب", "Name is required");
    if (!/^\S+@\S+\.\S+$/.test(form.email.trim())) er.email = L("بريد إلكتروني غير صالح", "Invalid email");
    if (form.phone.replace(/\D/g, "").length < 8) er.phone = L("رقم الهاتف غير صالح", "Invalid phone number");
    if (form.message.trim().length < 5) er.message = L("صف المشكلة باختصار", "Briefly describe the issue");
    setErrors(er);
    if (Object.keys(er).length) return;
    setPending(true);
    setSubmitError(null);
    try {
      const res = await fetch(`${apiBase}/api/maintenance-requests`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ service, name: form.name.trim(), email: form.email.trim(), phone: form.phone.trim(), message: form.message.trim() }),
      });
      if (res.status !== 201) throw new Error(String(res.status));
      const data = (await res.json()) as { id: number; status: string };
      setDone({ id: data.id });
    } catch {
      setSubmitError(L("تعذر إرسال الطلب. تحقق من البيانات وحاول مرة أخرى.", "Could not send the request. Check your details and try again."));
    } finally {
      setPending(false);
    }
  };

  const choose = (svc: Service) => {
    setService(svc);
    setErrors((e) => ({ ...e, service: "" }));
    // Phones/tablets: bring the form into view once a system is chosen.
    if (window.innerWidth < 1024) setTimeout(() => formRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 60);
  };
  const chosen = service ? systems.find((x) => x.service === service) : undefined;
  const Crumb = dir === "rtl" ? ChevronLeft : ChevronRight;
  const STEPS = [L("اختر الجهاز", "Choose the system"), L("صف المشكلة", "Describe the issue"), L("يتواصل معك فريقنا الفني", "Our technical team contacts you")];
  const film = (
    <div className="fm-corners-md overflow-hidden rounded-md ring-1 ring-white/10" style={{ ["--corner" as string]: "hsl(95 30% 80% / .7)" }}>
      <FilmPlayer startAt={10} poster={`${import.meta.env.BASE_URL}media/maintenance/candela-gentlelase-pro-frame.jpg`} testId="maintenance-film" videoTestId="video-maintenance" controlTestId="button-maintenance-motion"
        label={L("مشاهد صيانة من فيلم شركة مستقبل الطب", "Maintenance scenes from the Future Med Company film")}
        alt={lang === "ar" ? "فني صيانة شركة مستقبل الطب يعمل على جهاز Candela GentleLase Pro" : "Future Med Company service engineer working on a Candela GentleLase Pro"} />
    </div>
  );

  return (
    <div>
      <header className="fm-dark">
        <div className="fm-container grid gap-6 pb-6 pt-4 md:pb-10 md:pt-7 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)] lg:items-center lg:gap-12">
          <div>
            <nav aria-label={L("مسار التنقل", "Breadcrumb")} className="mb-3 text-[13px] text-white/55 md:mb-5">
              <ol className="flex items-center gap-1"><li><Link href="/" className="hover:text-white">{L("الرئيسية", "Home")}</Link></li><li aria-hidden="true"><Crumb className="h-3.5 w-3.5" /></li><li className="text-white/85">{L("الصيانة", "Maintenance")}</li></ol>
            </nav>
            <h1 className="font-display text-[1.6rem] font-bold leading-tight text-white md:text-[2.6rem]">{L("صيانة أجهزة الليزر الطبية", "Medical laser maintenance")}</h1>
            <p className="mt-2 max-w-xl text-sm leading-6 text-white/70 md:mt-3 md:text-base md:leading-7">{L("اختر الجهاز وأرسل وصفًا للمشكلة، وسيتواصل معك فريقنا الفني.", "Choose your system and describe the issue; our technical team will contact you.")}</p>
            <ol className="mt-5 hidden flex-wrap gap-x-6 gap-y-2 text-sm text-white/75 md:flex">
              {STEPS.map((t, i) => <li key={t} className="flex items-center gap-2"><span className="fm-num grid h-6 w-6 place-items-center rounded-full border border-white/25 text-[11px]">{i + 1}</span>{t}</li>)}
            </ol>
          </div>
          <div className="hidden lg:block">{film}</div>
        </div>
        <Ticks light className="opacity-50" />
      </header>

      <div className="fm-container py-6 md:py-12">
        <section aria-labelledby="m-step-1">
          <h2 id="m-step-1" className="mb-3 flex items-center gap-3 text-[15px] font-semibold md:mb-4"><span className="fm-num grid h-7 w-7 place-items-center rounded-full bg-[hsl(var(--brand-deep))] text-xs text-white">1</span>{L("اختر الجهاز", "Choose the system")}</h2>
          <div role="radiogroup" aria-label={L("الأجهزة المدعومة", "Supported systems")}
            className="-mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-2 pt-1 hide-scrollbar sm:mx-0 sm:grid sm:grid-cols-3 sm:overflow-visible sm:px-0 md:gap-5">
            {systems.map((s) => (
              <div key={s.id} className="w-[74%] shrink-0 snap-start sm:w-auto">
                <SystemCard s={s} tone="light" selected={!!s.service && service === s.service} onSelect={() => s.service && choose(s.service)} testId={`button-service-${s.service ?? "clarity-ii"}`} />
              </div>
            ))}
          </div>
          {errors.service && <p className="mt-2 text-sm text-destructive">{errors.service}</p>}
        </section>

        <div ref={formRef} className="mt-6 grid gap-6 md:mt-10 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,0.65fr)] lg:gap-10">
          <section className="rounded-2xl border bg-white p-4 sm:p-6 md:rounded-3xl md:p-7" aria-labelledby="m-step-2">
            {done ? (
              <div className="fm-rise py-8 text-center" data-testid="status-maintenance-success">
                <CheckCircle2 className="mx-auto h-12 w-12 text-primary" />
                <h2 className="mt-4 font-display text-xl font-bold">{L("تم استلام طلب الصيانة", "Maintenance request received")}</h2>
                <p className="mt-2 text-sm text-muted-foreground">{L("رقم الطلب", "Request number")}: <span className="fm-num" dir="ltr">#{done.id}</span></p>
                <p className="mt-1 text-sm text-muted-foreground">{L("سيتواصل معك فريقنا الفني.", "Our technical team will contact you.")}</p>
                <Button variant="outline" className="mt-6" onClick={() => { setDone(null); setForm({ name: "", email: "", phone: "", message: "" }); setService(null); }} data-testid="button-maintenance-new">{L("طلب جديد", "New request")}</Button>
              </div>
            ) : (
              <form onSubmit={submit} className="space-y-4" noValidate>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 id="m-step-2" className="flex items-center gap-3 text-[15px] font-semibold"><span className="fm-num grid h-7 w-7 place-items-center rounded-full bg-[hsl(var(--brand-deep))] text-xs text-white">2</span>{L("بيانات الطلب", "Request details")}</h2>
                  {chosen ? (
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-secondary px-3 py-1 text-xs font-semibold text-primary" data-testid="text-maintenance-chosen"><Wrench className="h-3.5 w-3.5" /><bdi>{chosen.brand} {chosen.name}</bdi></span>
                  ) : <span className="text-xs text-muted-foreground">{L("اختر الجهاز أولًا", "Choose a system first")}</span>}
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  {([
                    ["name", L("الاسم", "Name"), "text", "name", undefined],
                    ["phone", L("رقم الجوال", "Mobile number"), "tel", "tel", "tel"],
                    ["email", L("البريد الإلكتروني", "Email"), "email", "email", "email"],
                  ] as const).map(([k, label, type, ac, im]) => (
                    <div key={k} className={`space-y-1.5 ${k === "email" ? "sm:col-span-2" : ""}`}>
                      <Label htmlFor={`m-${k}`}>{label}</Label>
                      <Input id={`m-${k}`} type={type} autoComplete={ac} inputMode={im} dir={k === "name" ? undefined : "ltr"} value={form[k]} onChange={set(k)} aria-invalid={!!errors[k]} data-testid={`input-maintenance-${k}`} className="h-12 text-base" />
                      {errors[k] && <p className="text-xs text-destructive">{errors[k]}</p>}
                    </div>
                  ))}
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="m-message">{L("وصف المشكلة", "Issue description")}</Label>
                  <Textarea id="m-message" rows={4} value={form.message} onChange={set("message")} aria-invalid={!!errors.message} data-testid="input-maintenance-message" className="text-base"
                    placeholder={L("الطراز، ما الذي يحدث، ومتى بدأ", "Model, what is happening, and since when")} />
                  {errors.message && <p className="text-xs text-destructive">{errors.message}</p>}
                </div>
                {submitError && <p role="alert" className="rounded-xl bg-destructive/10 p-3 text-sm text-destructive" data-testid="text-maintenance-error">{submitError}</p>}
                <button type="submit" className="fm-btn fm-btn-primary h-12 w-full text-base" disabled={pending} data-testid="button-maintenance-submit">
                  {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4 rtl:-scale-x-100" />}{L("إرسال طلب الصيانة", "Send maintenance request")}
                </button>
                <p className="text-center text-xs text-muted-foreground">{L("لا يتم تأكيد أي موعد قبل تواصل الفريق الفني معك.", "No appointment is confirmed until our technical team contacts you.")}</p>
              </form>
            )}
          </section>

          <aside className="space-y-4">
            <div className="lg:hidden">
              <p className="mb-2 text-sm font-semibold">{L("فريقنا في العمل", "Our team at work")}</p>
              {film}
            </div>
            <div className="rounded-2xl bg-[hsl(var(--plate))] p-4 text-[13px] leading-6 text-muted-foreground md:p-5" data-testid="text-warranty">
              <p className="mb-1.5 font-semibold text-foreground">{L("الضمان", "Warranty")}</p>
              {warranty.data && warranty.data.length > 0
                ? warranty.data.map((w) => <p key={w.id} className="whitespace-pre-line"><span className="font-semibold text-foreground">{w.brand} · {w.scope}: </span>{L(w.termsAr, w.termsEn)}</p>)
                : <p>{L("تواصل مع شركة مستقبل الطب لتأكيد تغطية الضمان.", "Contact Future Med Company to confirm warranty coverage.")}</p>}
            </div>
            <div className="rounded-2xl border bg-white p-4 text-[13px] leading-6 md:p-5">
              <p className="mb-1.5 font-semibold">{L("Lutronic Clarity II", "Lutronic Clarity II")}</p>
              <p className="text-muted-foreground">{L("خدمة صيانة Clarity II قادمة قريبًا، ولا يمكن حجزها حاليًا.", "Clarity II maintenance is coming soon and cannot be booked yet.")}</p>
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
}
