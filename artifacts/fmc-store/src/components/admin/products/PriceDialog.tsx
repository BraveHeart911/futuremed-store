import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  useAdminSetProductPrice, useAdminSetVariantPrice, useAdminGetPriceHistory, getAdminGetPriceHistoryQueryKey,
} from "@workspace/api-client-react";
import type { AdminProduct } from "@workspace/api-client-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useToast } from "@/hooks/use-toast";
import { useI18n } from "@/lib/i18n";
import { formatSAR, RiyalSymbol } from "@/lib/format";
import { displayName, invalidateProductData, parseServerError } from "./product-admin-utils";

const parsePrice = (v: string): number | null | "bad" => {
  const t = v.trim();
  if (t === "") return null;
  const n = Number(t);
  return Number.isFinite(n) && n >= 0 && n <= 9_999_999 ? Math.round(n * 100) / 100 : "bad";
};

/**
 * Manual price edits for a product or its packs. Every change is written to the price history with the admin and time.
 * Prices entered here are VAT-exclusive (owner rule); the VAT rate is never filled in automatically.
 */
export function PriceDialog({ product, onClose }: { product: AdminProduct | null; onClose: () => void }) {
  const { lang } = useI18n();
  const ar = lang === "ar";
  const qc = useQueryClient();
  const { toast } = useToast();
  const productM = useAdminSetProductPrice();
  const variantM = useAdminSetVariantPrice();
  const history = useAdminGetPriceHistory(product?.id ?? 0, { query: { enabled: !!product, queryKey: getAdminGetPriceHistoryQueryKey(product?.id ?? 0) } });
  const [values, setValues] = useState<Record<string, string>>({});
  const [note, setNote] = useState("");

  const variants = (product?.variants ?? []).filter((v) => v.active);
  const hasPacks = variants.length > 0;

  useEffect(() => {
    if (!product) return;
    const v: Record<string, string> = { product: product.price == null ? "" : String(product.price) };
    (product.variants ?? []).forEach((x) => { v[`v${x.id}`] = x.price == null ? "" : String(x.price); });
    setValues(v);
    setNote("");
  }, [product]);

  if (!product) return null;

  const save = (key: string, current: number | null | undefined, variantId?: number) => {
    const price = parsePrice(values[key] ?? "");
    if (price === "bad") { toast({ title: ar ? "سعر غير صالح" : "Invalid price", variant: "destructive" }); return; }
    if (price === (current ?? null)) { toast({ title: ar ? "لم يتغير السعر" : "Price unchanged" }); return; }
    const data = { price, note: note.trim() || null };
    const opts = {
      onSuccess: () => {
        invalidateProductData(qc);
        qc.invalidateQueries({ queryKey: getAdminGetPriceHistoryQueryKey(product.id) });
        toast({ title: ar ? "تم تحديث السعر وتسجيله" : "Price updated and recorded" });
      },
      onError: (e: unknown) => toast({ title: ar ? "تعذر الحفظ" : "Could not save", description: parseServerError(e).message, variant: "destructive" }),
    };
    if (variantId != null) variantM.mutate({ id: variantId, data }, opts);
    else productM.mutate({ id: product.id, data }, opts);
  };

  const busy = productM.isPending || variantM.isPending;
  const row = (key: string, label: string, current: number | null | undefined, variantId?: number) => (
    <div key={key} className="flex flex-wrap items-end gap-2 rounded-lg border p-3" data-testid={`row-price-${key}`}>
      <div className="min-w-[10rem] flex-1">
        <p className="text-sm font-medium">{label}</p>
        <p className="text-xs text-muted-foreground">{ar ? "الحالي: " : "Current: "}{current == null ? (ar ? "غير محدد" : "Not set") : formatSAR(current)}</p>
      </div>
      <label className="flex items-center gap-1.5 text-xs text-muted-foreground">
        <RiyalSymbol className="text-foreground" />
        <Input dir="ltr" inputMode="decimal" className="h-9 w-32" value={values[key] ?? ""} placeholder={ar ? "فارغ = غير محدد" : "Empty = not set"}
          onChange={(e) => setValues((s) => ({ ...s, [key]: e.target.value }))} data-testid={`input-price-${key}`} aria-label={label} />
      </label>
      <Button size="sm" disabled={busy} onClick={() => save(key, current, variantId)} data-testid={`button-save-price-${key}`}>{ar ? "حفظ" : "Save"}</Button>
    </div>
  );

  return (
    <Dialog open={!!product} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="w-[calc(100vw-1rem)] max-w-[calc(100vw-1rem)] sm:max-w-[620px] max-h-[90vh] overflow-y-auto overflow-x-hidden">
        <DialogHeader>
          <DialogTitle>{ar ? "تعديل السعر" : "Edit price"} — {displayName(product, lang)}</DialogTitle>
          <DialogDescription>
            {ar ? "الأسعار المدخلة غير شاملة ضريبة القيمة المضافة. نسبة الضريبة لا تُعبأ تلقائيًا. كل تعديل يُسجَّل باسم المشرف ووقته."
              : "Prices entered here exclude VAT. The VAT rate is never filled in automatically. Every change is logged with the admin and time."}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-2">
          {hasPacks
            ? variants.map((v) => row(`v${v.id}`, `${ar ? "عبوة" : "Pack"}: ${v.packLabel}`, v.price, v.id))
            : row("product", ar ? "سعر المنتج" : "Product price", product.price)}
          {hasPacks && <p className="text-xs text-muted-foreground">{ar ? "المنتج له عبوات؛ السعر يُحدد لكل عبوة وليس للمنتج الأب." : "This product has packs; prices are set per pack, not on the parent."}</p>}
          <label className="block text-sm">
            <span className="text-xs text-muted-foreground">{ar ? "ملاحظة (اختيارية، تُحفظ في السجل)" : "Note (optional, stored in history)"}</span>
            <Input value={note} maxLength={500} onChange={(e) => setNote(e.target.value)} data-testid="input-price-note" />
          </label>
        </div>

        <section className="mt-2">
          <h3 className="mb-2 text-sm font-semibold">{ar ? "سجل الأسعار" : "Price history"}</h3>
          {history.isLoading ? <p className="text-xs text-muted-foreground">…</p> : !history.data || history.data.length === 0 ? (
            <p className="text-xs text-muted-foreground" data-testid="text-price-history-empty">{ar ? "لا توجد تعديلات مسجلة." : "No recorded changes."}</p>
          ) : (
            <ul className="divide-y rounded-lg border text-xs" data-testid="list-price-history">
              {history.data.map((h) => (
                <li key={h.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
                  <span className="min-w-0">
                    {h.packLabel ? <span className="font-medium">{h.packLabel} · </span> : null}
                    <span>{h.oldPrice == null ? (ar ? "غير محدد" : "not set") : formatSAR(h.oldPrice)}</span>
                    <span className="mx-1">→</span>
                    <span className="font-semibold">{h.newPrice == null ? (ar ? "غير محدد" : "not set") : formatSAR(h.newPrice)}</span>
                    {h.note ? <span className="block text-muted-foreground">{h.note}</span> : null}
                  </span>
                  <span className="text-muted-foreground" dir="ltr">{h.adminEmail ?? "—"} · {new Date(h.createdAt).toLocaleString(ar ? "ar-SA-u-nu-latn" : "en-GB")}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </DialogContent>
    </Dialog>
  );
}
