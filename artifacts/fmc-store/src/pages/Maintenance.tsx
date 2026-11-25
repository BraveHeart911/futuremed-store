import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { CheckCircle2, Clock, Loader2, Wrench } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/PageHeader";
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

  // Only Admin-approved warranty text is ever shown; with none approved, a neutral contact notice appears instead.
  const warranty = useQuery({ queryKey: ["/api/warranty"], queryFn: async () => {
    const r = await fetch(`${apiBase}/api/warranty`);
    if (!r.ok) throw new Error(String(r.status));
    return (await r.json()) as { id: number; brand: string; scope: string; termsAr: string; termsEn: string }[];
  } });

  const services = [
    { id: "candela-gentle" as const, brand: "Candela", name: L("جميع طرازات Gentle", "All Gentle models"), detail: "GentleLase · GentleYAG · GentleMax · GentleMax Pro", available: true },
    { id: "lutronic-spectra" as const, brand: "Lutronic", name: "Spectra", detail: L("صيانة وفحص", "Service and inspection"), available: true },
    { id: null, brand: "Lutronic", name: "Clarity II", detail: L("قريبًا — الحجز غير متاح", "Coming soon — booking not available"), available: false },
  ];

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

  return (
    <div>
      <PageHeader eyebrow="MAINTENANCE" title={L("خدمة الصيانة والدعم الفني", "Maintenance & technical support")} lead={L("اختر الجهاز وأرسل وصفًا للمشكلة، وسيتواصل معك فريقنا الفني.", "Choose your system and describe the issue; our technical team will contact you.")} />
      <div className="mx-auto max-w-5xl px-4 sm:px-6 py-10 grid gap-8 lg:grid-cols-[1fr_1.2fr]">
        <div className="space-y-3">
          <p className="fm-eyebrow text-muted-foreground">{L("الأجهزة المدعومة", "Supported systems")}</p>
          {services.map((s) => {
            const selected = s.id && service === s.id;
            return (
              <button
                key={s.name}
                type="button"
                disabled={!s.available}
                onClick={() => s.id && setService(s.id)}
                aria-pressed={!!selected}
                data-testid={`button-service-${s.id ?? "clarity-ii"}`}
                className={`w-full rounded-2xl border p-4 text-start transition-all ${selected ? "border-primary bg-secondary ring-1 ring-primary" : s.available ? "bg-card hover:border-primary/40" : "bg-muted/50 cursor-not-allowed opacity-80"}`}
              >
                <div className="flex items-start justify-between gap-3">
                  {!s.available && (
                    // No authorized Clarity II photo has been supplied; a labelled neutral placeholder stands in.
                    <span className="grid h-14 w-14 shrink-0 place-items-center rounded-xl border border-dashed bg-white text-center text-[9px] leading-tight text-muted-foreground" data-testid="placeholder-clarity-ii-image" role="img" aria-label={L("صورة جهاز Clarity II غير متوفرة بعد", "Clarity II image not yet available")}>
                      {L("الصورة قريبًا", "Image pending")}
                    </span>
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="font-mono text-xs text-muted-foreground" dir="ltr">{s.brand}</p>
                    <p className="font-display font-semibold mt-0.5">{s.name}</p>
                    <p className="text-xs text-muted-foreground mt-1">{s.detail}</p>
                  </div>
                  {s.available ? (
                    <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-accent px-2.5 py-1 text-[11px] font-semibold text-accent-foreground"><CheckCircle2 className="h-3 w-3" />{L("متاحة الآن", "Available")}</span>
                  ) : (
                    <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-amber-100 px-2.5 py-1 text-[11px] font-semibold text-amber-900"><Clock className="h-3 w-3" />{L("قريبًا", "Coming soon")}</span>
                  )}
                </div>
              </button>
            );
          })}
          {errors.service && <p className="text-sm text-destructive">{errors.service}</p>}
          <div className="text-xs text-muted-foreground pt-2" data-testid="text-warranty">
            {warranty.data && warranty.data.length > 0
              ? warranty.data.map((w) => <p key={w.id} className="whitespace-pre-line"><span className="font-semibold">{w.brand} · {w.scope}: </span>{L(w.termsAr, w.termsEn)}</p>)
              : <p>{L("تواصل مع Future Medical لتأكيد تغطية الضمان.", "Contact Future Medical to confirm warranty coverage.")}</p>}
          </div>
        </div>

        <div className="rounded-3xl border bg-card p-5 sm:p-7">
          {done ? (
            <div className="py-8 text-center fm-rise" data-testid="status-maintenance-success">
              <CheckCircle2 className="mx-auto h-12 w-12 text-primary" />
              <h2 className="font-display text-xl font-bold mt-4">{L("تم استلام طلب الصيانة", "Maintenance request received")}</h2>
              <p className="mt-2 text-sm text-muted-foreground">{L("رقم الطلب", "Request number")}: <span className="font-mono" dir="ltr">#{done.id}</span></p>
              <Button variant="outline" className="mt-6" onClick={() => { setDone(null); setForm({ name: "", email: "", phone: "", message: "" }); setService(null); }} data-testid="button-maintenance-new">{L("طلب جديد", "New request")}</Button>
            </div>
          ) : (
            <form onSubmit={submit} className="space-y-4" noValidate>
              <div className="flex items-center gap-2 mb-2"><Wrench className="h-5 w-5 text-primary" /><h2 className="font-display text-lg font-semibold">{L("بيانات الطلب", "Request details")}</h2></div>
              {([
                ["name", L("الاسم", "Name"), "text", "rtl"],
                ["email", L("البريد الإلكتروني", "Email"), "email", "ltr"],
                ["phone", L("رقم الجوال", "Mobile number"), "tel", "ltr"],
              ] as const).map(([k, label, type, d]) => (
                <div key={k} className="space-y-1.5">
                  <Label htmlFor={`m-${k}`}>{label}</Label>
                  <Input id={`m-${k}`} type={type} dir={d === "ltr" ? "ltr" : undefined} value={form[k]} onChange={set(k)} aria-invalid={!!errors[k]} data-testid={`input-maintenance-${k}`} />
                  {errors[k] && <p className="text-xs text-destructive">{errors[k]}</p>}
                </div>
              ))}
              <div className="space-y-1.5">
                <Label htmlFor="m-message">{L("وصف المشكلة", "Issue description")}</Label>
                <Textarea id="m-message" rows={4} value={form.message} onChange={set("message")} aria-invalid={!!errors.message} data-testid="input-maintenance-message" />
                {errors.message && <p className="text-xs text-destructive">{errors.message}</p>}
              </div>
              {submitError && <p role="alert" className="rounded-xl bg-destructive/10 p-3 text-sm text-destructive" data-testid="text-maintenance-error">{submitError}</p>}
              <Button type="submit" className="w-full h-12 rounded-full" disabled={pending} data-testid="button-maintenance-submit">
                {pending ? <Loader2 className="h-4 w-4 me-2 animate-spin" /> : <Wrench className="h-4 w-4 me-2" />}{L("اطلب الصيانة", "Request service")}
              </Button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
