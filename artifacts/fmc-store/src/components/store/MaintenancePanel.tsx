import { Link } from "wouter";
import { CheckCircle2, Clock, Wrench } from "lucide-react";
import { useL } from "@/lib/l";

/** Same three systems as the Maintenance page; Clarity II is shown as Coming Soon and is never bookable. */
export function useMaintenanceSystems() {
  const L = useL();
  return [
    { id: "candela-gentle", brand: "Candela", name: L("جميع طرازات Gentle", "All Gentle models"), available: true },
    { id: "lutronic-spectra", brand: "Lutronic", name: "Spectra", available: true },
    { id: "clarity-ii", brand: "Lutronic", name: "Clarity II", available: false },
  ] as const;
}

export function MaintenancePanel({ linkless = false }: { linkless?: boolean }) {
  const L = useL();
  const systems = useMaintenanceSystems();
  return (
    <section className="rounded-2xl border bg-white p-4 sm:p-5" aria-labelledby="maint-panel-title" data-testid="panel-maintenance">
      <div className="flex items-center gap-3">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-secondary text-primary"><Wrench className="h-5 w-5" /></span>
        <div className="min-w-0">
          <h2 id="maint-panel-title" className="font-display font-semibold">{L("خدمة الصيانة", "Maintenance service")}</h2>
          <p className="text-xs text-muted-foreground">{L("صيانة الأجهزة المدعومة عبر فريقنا الفني", "Service for supported systems by our technical team")}</p>
        </div>
      </div>
      <ul className="mt-4 divide-y rounded-xl border">
        {systems.map((s) => (
          <li key={s.id} className="flex items-center justify-between gap-3 px-3 py-2.5" data-testid={`row-maint-${s.id}`}>
            <span className="min-w-0 text-sm"><span className="text-xs text-muted-foreground" dir="ltr">{s.brand}</span> <span className="font-medium">{s.name}</span></span>
            {s.available ? (
              <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-accent px-2.5 py-0.5 text-[11px] font-semibold text-accent-foreground"><CheckCircle2 className="h-3 w-3" />{L("متاحة", "Available")}</span>
            ) : (
              <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-semibold text-amber-900"><Clock className="h-3 w-3" />{L("قريبًا", "Coming soon")}</span>
            )}
          </li>
        ))}
      </ul>
      {linkless ? (
        <span className="mt-4 flex h-11 w-full items-center justify-center rounded-xl border text-sm font-semibold text-muted-foreground">{L("طلب صيانة", "Request service")}</span>
      ) : (
        <Link href="/maintenance" className="mt-4 flex h-11 w-full items-center justify-center gap-2 rounded-xl border border-primary/30 text-sm font-semibold text-primary hover:bg-secondary" data-testid="link-panel-maintenance">
          <Wrench className="h-4 w-4" />{L("طلب صيانة", "Request service")}
        </Link>
      )}
    </section>
  );
}
