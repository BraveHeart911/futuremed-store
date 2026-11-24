import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { formatSAR } from "@/lib/format";

export interface PackOption {
  id: number;
  packLabel: string;
  price?: number | null;
  available: boolean;
}

/** Minimal pack chooser built on the existing toggle group. Nothing is pre-selected: the buyer must choose. */
export function PackSelector({ packs, value, onChange, lang, disabledAll = false }: {
  packs: PackOption[];
  value: number | null;
  onChange: (id: number | null) => void;
  lang: "ar" | "en" | string;
  disabledAll?: boolean;
}) {
  const ar = lang === "ar";
  const label = (p: string) => (ar ? p.replace(/^Set of (\d+)$/, "مجموعة من $1") : p);
  return (
    <div className="mb-8">
      <label className="block text-sm font-medium mb-3" id="pack-selector-label">{ar ? "اختر العبوة" : "Choose pack"}</label>
      <ToggleGroup type="single" variant="outline" aria-labelledby="pack-selector-label" className="flex flex-wrap justify-start gap-2"
        value={value == null ? "" : String(value)} onValueChange={(v) => onChange(v ? Number(v) : null)}>
        {packs.map((p) => (
          <ToggleGroupItem key={p.id} value={String(p.id)} disabled={disabledAll || !p.available} className="h-auto px-4 py-2 flex-col items-start"
            data-testid={`toggle-pack-${p.id}`}>
            <span className="font-medium">{label(p.packLabel)}</span>
            {p.price != null && <span className="text-xs text-muted-foreground">{formatSAR(p.price)}</span>}
            {!p.available && <span className="text-[10px] text-muted-foreground">{ar ? "غير متاح" : "Unavailable"}</span>}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
    </div>
  );
}
