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
          <div key={m.id} className={`rounded-2xl border bg-white p-3 transition-[border-color,box-shadow] duration-200 sm:p-4 ${active ? "border-primary shadow-[0_0_0_3px_hsl(var(--primary)/.14),var(--shadow-md)]" : "border-[hsl(var(--primary)/.16)] shadow-sm hover:border-[hsl(var(--primary)/.4)]"}`}>
            <button type="button" onClick={() => onMaker(m.id)} aria-pressed={active} data-testid={`button-manufacturer-${m.id}`}
              className="flex min-h-[44px] w-full flex-col gap-3 rounded-xl text-start outline-none focus-visible:ring-2 focus-visible:ring-[hsl(var(--ring))] focus-visible:ring-offset-2 focus-visible:ring-offset-white">
              <span className={`flex h-24 w-full items-center justify-center rounded-xl border px-4 py-3 transition-colors sm:h-28 ${active ? "border-[hsl(var(--primary)/.25)] bg-white" : "border-[hsl(var(--border))] bg-[hsl(48_20%_99%)]"}`}>
                <img src={`${import.meta.env.BASE_URL}${m.logo}`} alt={m.id === "lutronic" ? "Cynosure Lutronic" : "Candela"} className="h-full w-full object-contain" />
              </span>
              <span className="flex w-full items-center gap-3">
                <span className="min-w-0 flex-1">
                  <span className="block font-display text-base font-bold text-[hsl(var(--brand-deep))]"><bdi>{m.label}</bdi></span>
                  <span className="block text-xs text-muted-foreground">{active ? L("الشركة المختارة", "Selected manufacturer") : L("اختر لعرض الطرازات", "Select to show models")}</span>
                </span>
                <span aria-hidden="true" className={`grid h-6 w-6 shrink-0 place-items-center rounded-full border transition-colors ${active ? "border-primary bg-primary text-primary-foreground" : "border-[hsl(var(--input))] bg-white"}`}>{active && <Check className="h-3.5 w-3.5" />}</span>
              </span>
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
                    className={`flex min-h-[44px] items-center justify-between gap-2 rounded-lg border px-3 py-2 text-start text-sm outline-none transition-colors focus-visible:ring-2 focus-visible:ring-[hsl(var(--ring))] focus-visible:ring-offset-1
                      ${sel ? "border-primary bg-primary font-semibold text-primary-foreground"
                        : md.soon ? "cursor-not-allowed border-dashed border-[hsl(var(--input))] bg-[hsl(var(--muted))] text-muted-foreground"
                        : active ? "border-[hsl(var(--primary)/.25)] bg-[hsl(var(--secondary))] font-medium text-[hsl(var(--secondary-foreground))] hover:border-primary hover:bg-[hsl(var(--accent))]" : "cursor-not-allowed border-[hsl(var(--border))] bg-[hsl(var(--muted)/.6)] text-[hsl(var(--muted-foreground)/.85)]"}`}>
                    <bdi dir="ltr">{md.name}</bdi>
                    {md.soon ? <span className="rounded-full border border-[hsl(var(--signal)/.4)] bg-[hsl(var(--signal)/.1)] px-2 py-0.5 text-[10px] font-semibold uppercase text-[hsl(38_70%_32%)]">{L("قريبًا", "Coming Soon")}</span>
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
