import { Link } from "wouter";
import { Wrench } from "lucide-react";
import { useL } from "@/lib/l";
import { StatusPill } from "@/components/store/kit";

/**
 * Single source for the approved maintenance scope. Clarity II is Coming Soon and is never bookable.
 * `service` is the id accepted by POST /api/maintenance-requests; null means not bookable.
 */
const STILLS = `${import.meta.env.BASE_URL}media/maintenance/`;
/**
 * `image` shows the machine only (owner request, 2026-12-12): GentleLase Pro and Spectra XT are cut out of the approved
 * FMC film frames, Clarity II out of the owner's product photograph (see public/media/maintenance/README.md).
 */
export function useMaintenanceSystems() {
  const L = useL();
  return [
    { id: "candela-gentle", service: "candela-gentle" as const, brand: "Candela", name: "Gentle", models: L("جميع الطرازات", "All models"), pictured: "GentleLase Pro", image: `${STILLS}candela-gentlelase-pro-machine.webp`, available: true },
    { id: "lutronic-spectra", service: "lutronic-spectra" as const, brand: "Lutronic", name: "Spectra · Spectra XT", models: L("يشمل Spectra XT", "Including Spectra XT"), pictured: "Spectra XT", image: `${STILLS}lutronic-spectra-xt-machine.webp`, available: true },
    { id: "clarity-ii", service: null, brand: "Lutronic", name: "Clarity II", models: L("الحجز غير متاح حتى إطلاق الخدمة", "Booking opens when the service launches"), pictured: "Clarity II", image: `${STILLS}lutronic-clarity-ii-machine.webp`, available: false },
  ] as const;
}

/** Compact maintenance cross-link used on product pages and the Admin store preview. */
export function MaintenancePanel({ linkless = false }: { linkless?: boolean }) {
  const L = useL();
  const systems = useMaintenanceSystems();
  return (
    <section className="rounded-2xl border bg-white p-4 sm:p-5" aria-labelledby="maint-panel-title" data-testid="panel-maintenance">
      <div className="flex items-center gap-3">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-[10px] bg-secondary text-primary"><Wrench className="h-5 w-5" /></span>
        <div className="min-w-0">
          <h2 id="maint-panel-title" className="font-display font-semibold">{L("خدمة الصيانة", "Maintenance service")}</h2>
          <p className="text-xs text-muted-foreground">{L("صيانة الأجهزة المدعومة عبر فريقنا الفني", "Service for supported systems by our technical team")}</p>
        </div>
      </div>
      <ul className="mt-4 divide-y rounded-xl border">
        {systems.map((s) => (
          <li key={s.id} className="flex items-center justify-between gap-3 px-3 py-2.5" data-testid={`row-maint-${s.id}`}>
            <span className="min-w-0 text-sm"><span className="fm-num text-[11px] text-muted-foreground" dir="ltr">{s.brand}</span> <span className="font-medium">{s.name}</span></span>
            {s.available ? <StatusPill kind="available">{L("متاحة", "Available")}</StatusPill> : <StatusPill kind="soon">{L("قريبًا", "Coming soon")}</StatusPill>}
          </li>
        ))}
      </ul>
      {linkless ? (
        <span className="mt-4 flex h-11 w-full items-center justify-center rounded-[10px] border text-sm font-semibold text-muted-foreground">{L("طلب صيانة", "Request service")}</span>
      ) : (
        <Link href="/maintenance" className="fm-btn fm-btn-outline mt-4 w-full text-sm" data-testid="link-panel-maintenance">
          <Wrench className="h-4 w-4" />{L("طلب صيانة", "Request service")}
        </Link>
      )}
    </section>
  );
}
