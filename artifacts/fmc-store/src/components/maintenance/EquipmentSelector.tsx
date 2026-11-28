import { Check } from "lucide-react";
import { useL } from "@/lib/l";
import { MAKERS, type Maker } from "./catalog";

export function EquipmentSelector({ maker, model, onMaker, onModel }: {
  maker: Maker | null; model: string | null;
  onMaker: (m: Maker) => void; onModel: (name: string) => void;
}) {
  const L = useL();
  return (
    <div className="grid gap-3 md:grid-cols-2 md:gap-4">
      {MAKERS.map((m) => {
        const active = maker === m.id;
        return (
          <div key={m.id} className={`rounded-2xl border p-3 transition-colors sm:p-4 ${active ? "border-[hsl(var(--brand-mint))] bg-white/[.07]" : "border-white/12 bg-white/[.03]"}`}>
            <button type="button" onClick={() => onMaker(m.id)} aria-pressed={active} data-testid={`button-manufacturer-${m.id}`}
              className="flex min-h-[44px] w-full items-center gap-3 rounded-xl text-start outline-none focus-visible:ring-2 focus-visible:ring-[hsl(var(--brand-mint))] focus-visible:ring-offset-2 focus-visible:ring-offset-[hsl(var(--brand-deep))]">
              <span className="grid h-14 w-28 shrink-0 place-items-center overflow-hidden rounded-lg bg-white p-1.5 sm:w-32">
                <img src={`${import.meta.env.BASE_URL}${m.logo}`} alt={m.id === "lutronic" ? "Cynosure Lutronic" : "Candela"} className="max-h-full max-w-full object-contain" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block font-display text-base font-bold text-white"><bdi>{m.label}</bdi></span>
                <span className="block text-xs text-white/60">{active ? L("الشركة المختارة", "Selected manufacturer") : L("اختر لعرض الطرازات", "Select to show models")}</span>
              </span>
              <span aria-hidden="true" className={`grid h-6 w-6 shrink-0 place-items-center rounded-full border ${active ? "border-[hsl(var(--brand-mint))] bg-[hsl(var(--brand-mint))] text-[hsl(var(--brand-deep))]" : "border-white/30"}`}>{active && <Check className="h-3.5 w-3.5" />}</span>
            </button>
            <div role="radiogroup" aria-label={L(`طرازات ${m.label}`, `${m.label} models`)} className="mt-3 grid grid-cols-1 gap-2 min-[380px]:grid-cols-2">
              {m.models.map((md) => {
                const sel = active && model === md.name;
                const disabled = !active || !!md.soon;
                return (
                  <button key={md.slug} type="button" role="radio" aria-checked={sel} disabled={disabled} aria-disabled={disabled}
                    onClick={() => !disabled && onModel(md.name)} data-testid={`button-model-${md.slug}`}
                    onKeyDown={e => {
                      if (!["ArrowRight", "ArrowLeft", "ArrowUp", "ArrowDown", "Home", "End"].includes(e.key)) return;
                      e.preventDefault();
                      const buttons = Array.from(e.currentTarget.parentElement!.querySelectorAll<HTMLButtonElement>('button:not(:disabled)'));
                      const at = buttons.indexOf(e.currentTarget);
                      const rtl = document.documentElement.dir === "rtl";
                      const forward = e.key === "ArrowDown" || e.key === (rtl ? "ArrowLeft" : "ArrowRight");
                      const next = e.key === "Home" ? 0 : e.key === "End" ? buttons.length - 1 : (at + (forward ? 1 : -1) + buttons.length) % buttons.length;
                      buttons[next]?.focus(); buttons[next]?.click();
                    }}
                    className={`flex min-h-[44px] items-center justify-between gap-2 rounded-lg border px-3 py-2 text-start text-sm outline-none transition-colors focus-visible:ring-2 focus-visible:ring-[hsl(var(--brand-mint))]
                      ${sel ? "border-[hsl(var(--brand-mint))] bg-[hsl(var(--brand-mint))] font-semibold text-[hsl(var(--brand-deep))]"
                        : md.soon ? "cursor-not-allowed border-dashed border-white/15 text-white/40"
                        : active ? "border-white/20 text-white hover:border-white/45 hover:bg-white/[.06]" : "cursor-not-allowed border-white/10 text-white/35"}`}>
                    <bdi dir="ltr">{md.name}</bdi>
                    {md.soon ? <span className="rounded-full border border-white/20 px-2 py-0.5 text-[10px] uppercase">{L("قريبًا", "Coming Soon")}</span>
                      : sel ? <Check className="h-4 w-4 shrink-0" aria-hidden="true" /> : null}
                  </button>
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
}
