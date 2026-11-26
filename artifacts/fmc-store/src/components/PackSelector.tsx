import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { formatSAR } from "@/lib/format";

export interface PackOption {
  id: number;
  packLabel: string;
  price?: number | null;
  /** Server-computed VAT-inclusive unit price, when known. */
  priceWithVat?: number | null;
  available: boolean;
}

/** Minimal pack chooser built on the existing toggle group. Nothing is pre-selected: the buyer must choose. */
export function PackSelector({ packs, value, onChange, lang, disabledAll = false, inspectOnly = false }: {
  packs: PackOption[];
  value: number | null;
  onChange: (id: number | null) => void;
  lang: "ar" | "en" | string;
  disabledAll?: boolean;
  inspectOnly?: boolean;
}) {
  const ar = lang === "ar";
  const label = (p: string) => (ar ? p.replace(/^Set of (\d+)$/, "مجموعة من $1") : p);
  return (
    <div>
      <div className="mb-3 flex items-center justify-between gap-3">
        <label className="block text-sm font-semibold" id="pack-selector-label">{ar ? "اختر العبوة" : "Choose pack"}</label>
        {value == null && !disabledAll && <span className="text-xs text-muted-foreground">{ar ? "مطلوب قبل الإضافة للسلة" : "Required before adding to cart"}</span>}
      </div>
      <ToggleGroup type="single" variant="outline" aria-labelledby="pack-selector-label" className="grid grid-cols-2 gap-2"
        value={value == null ? "" : String(value)} onValueChange={(v) => onChange(v ? Number(v) : null)}>
        {packs.map((p) => (
          <ToggleGroupItem key={p.id} value={String(p.id)} disabled={disabledAll || (!inspectOnly && !p.available)} className="h-auto min-h-[4.5rem] w-full flex-col items-start justify-center gap-0.5 rounded-xl border-border bg-white px-4 py-2.5 text-start shadow-none hover:border-primary/50 hover:bg-white data-[state=on]:border-[hsl(var(--brand-deep))] data-[state=on]:bg-[hsl(var(--background))] data-[state=on]:ring-1 data-[state=on]:ring-[hsl(var(--brand-deep))]"
            data-testid={`toggle-pack-${p.id}`}>
            <span className="font-semibold">{label(p.packLabel)}</span>
            {p.price != null && <span className="text-[13px] font-medium text-foreground/80" dir="ltr">{formatSAR(p.price)}</span>}
            {p.priceWithVat != null && p.priceWithVat !== p.price && <span className="text-[10px] text-muted-foreground">{ar ? "شامل الضريبة " : "Incl. VAT "}<bdi dir="ltr">{formatSAR(p.priceWithVat)}</bdi></span>}
            {p.price == null && inspectOnly && <span className="text-xs">{ar ? "السعر غير معروف" : "Price unknown"}</span>}
            {!p.available && <span className="text-[10px] text-muted-foreground">{inspectOnly ? (ar ? "التوفر غير مؤكّد — معاينة فقط" : "Availability unconfirmed — preview only") : ar ? "غير متاح" : "Unavailable"}</span>}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
    </div>
  );
}
