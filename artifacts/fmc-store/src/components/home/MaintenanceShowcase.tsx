import { Link } from "wouter";
import { ArrowLeft, ArrowRight, ImageOff, Wrench } from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { useL } from "@/lib/l";
import { StatusPill } from "@/components/store/kit";
import { useMaintenanceSystems } from "@/components/store/MaintenancePanel";

/** One maintenance system as a photographic card. Shared by the home band and the maintenance page. */
export function SystemCard({ s, tone = "dark", selected, onSelect, testId }: {
  s: ReturnType<typeof useMaintenanceSystems>[number]; tone?: "dark" | "light";
  selected?: boolean; onSelect?: () => void; testId?: string;
}) {
  const L = useL();
  const { dir } = useI18n();
  const Arrow = dir === "rtl" ? ArrowLeft : ArrowRight;
  const dark = tone === "dark";
  // Machine-only cut-outs on a soft studio plate, the same treatment for all three systems.
  const media = (
    <span className={`fm-machine-plate relative block aspect-[1/1] w-full overflow-hidden ${dark ? "" : "border-b"}`}>
      {s.image ? (
        <img src={s.image} alt={L(`جهاز ${s.brand} ${s.pictured}`, `${s.brand} ${s.pictured} laser system`)} loading="lazy" width={640} height={800}
          data-testid={`image-system-${s.id}`}
          className="relative z-[1] mx-auto h-full w-auto object-contain py-[6%] drop-shadow-[0_18px_22px_rgba(0,0,0,.22)] transition-transform duration-700 ease-out group-hover:-translate-y-1 group-hover:scale-[1.03]" />
      ) : (
        // Missing imagery stays explicit; never substitute a photograph of another system.
        <span className={`grid h-full w-full place-items-center border-b border-dashed text-center ${dark ? "border-white/15 text-white/50" : "border-border text-muted-foreground"}`}
          role="img" aria-label={L("صورة الجهاز المعتمدة غير متوفرة بعد", "Approved system photo not yet available")} data-testid="placeholder-system-image">
          <span className="flex flex-col items-center gap-2 px-6 text-xs"><ImageOff className="h-6 w-6 opacity-70" />{L("الصورة المعتمدة قيد التوفير", "Approved photo to follow")}</span>
        </span>
      )}
      <span className="absolute inset-x-[18%] bottom-[5%] z-0 h-[7%] rounded-[50%] bg-black/25 blur-md" aria-hidden="true" />
    </span>
  );
  const body = (
    <span className="flex flex-1 items-end justify-between gap-3 p-4">
      <span className="min-w-0">
        <span className={`fm-num block text-[11px] ${dark ? "text-white/50" : "text-muted-foreground"}`} dir="ltr" style={{ textAlign: "start" }}>{s.brand}</span>
        <span className="mt-0.5 block font-display text-[1.05rem] font-semibold leading-snug">{s.name}</span>
        <span className={`mt-1 block text-xs leading-5 ${dark ? "text-white/55" : "text-muted-foreground"}`}>{s.available ? s.models : L("قريبًا — الحجز غير متاح", "Coming soon — not bookable")}</span>
      </span>
      {s.available ? (
        onSelect ? (
          <span className={`grid h-6 w-6 shrink-0 place-items-center rounded-full border-2 ${selected ? "border-primary" : "border-input"}`} aria-hidden="true">{selected && <span className="h-3 w-3 rounded-full bg-primary" />}</span>
        ) : (
          <span className={`fm-btn h-10 min-h-0 shrink-0 px-4 text-sm ${dark ? "fm-btn-light" : "fm-btn-primary"}`}>{L("احجز", "Book")}<Arrow className="h-4 w-4" /></span>
        )
      ) : <StatusPill kind="soon" testId={onSelect ? undefined : "status-home-clarity-soon"}>{L("قريبًا", "Coming soon")}</StatusPill>}
    </span>
  );
  const base = `group flex h-full w-full flex-col overflow-hidden rounded-2xl text-start transition-all ${dark ? "bg-[hsl(var(--brand-deep-2))] text-white ring-1 ring-white/10" : "border bg-white"}`;
  if (onSelect) {
    return (
      <button type="button" role="radio" aria-checked={!!selected} disabled={!s.available} onClick={onSelect} data-testid={testId}
        className={`${base} ${selected ? "ring-2 ring-primary ring-offset-2 ring-offset-[hsl(var(--background))]" : s.available ? "hover:border-primary/50 hover:shadow-[var(--shadow-md)]" : "cursor-not-allowed opacity-80"}`}>
        {media}{body}
      </button>
    );
  }
  if (!s.available) return <div className={`${base} opacity-90`} data-testid={testId}>{media}{body}</div>;
  return <Link href={`/maintenance?service=${s.service}`} className={`${base} hover:ring-white/30`} data-testid={testId}>{media}{body}</Link>;
}

/** Home maintenance band: the approved scope with the supported systems pictured, each bookable in one tap. */
export function MaintenanceShowcase() {
  const L = useL();
  const systems = useMaintenanceSystems();
  return (
    <section className="fm-dark py-10 md:py-16" aria-labelledby="home-maintenance">
      <div className="fm-container">
        <div className="mb-5 flex flex-wrap items-end justify-between gap-4 md:mb-8">
          <div className="max-w-2xl">
            <p className="fm-overline text-[hsl(var(--brand-mint))]" dir="ltr" style={{ textAlign: "start" }}>Maintenance</p>
            <h2 id="home-maintenance" className="mt-2 font-display text-xl font-bold text-white md:text-[1.9rem]">{L("صيانة أجهزة الليزر الطبية", "Medical laser maintenance")}</h2>
            <p className="mt-2 text-sm leading-6 text-white/65 md:text-[15px]">{L("اختر جهازك وأرسل الطلب، وسيتواصل معك فريقنا الفني مباشرة.", "Choose your system and send a request; our technical team contacts you directly.")}</p>
          </div>
          <Link href="/maintenance" className="fm-btn fm-btn-ghost-light hidden h-11 md:inline-flex" data-testid="link-home-maintenance"><Wrench className="h-4 w-4" />{L("طلب صيانة", "Request maintenance")}</Link>
        </div>
        <ul className="-mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-1 hide-scrollbar sm:mx-0 sm:grid sm:grid-cols-3 sm:overflow-visible sm:px-0 md:gap-5">
          {systems.map((s) => (
            <li key={s.id} className="w-[78%] shrink-0 snap-start sm:w-auto" data-testid={`row-home-maint-${s.id}`}>
              <SystemCard s={s} testId={s.available ? `link-home-book-${s.id}` : undefined} />
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
