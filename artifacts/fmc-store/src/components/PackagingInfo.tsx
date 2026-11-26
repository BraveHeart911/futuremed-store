import { useL } from "@/lib/l";

export function PackagingInfo({ packLabel, packQuantity, salesUnit }: {
  packLabel?: string | null; packQuantity?: number | null; salesUnit?: string | null;
}) {
  const L = useL();
  if (!packLabel && packQuantity == null && !salesUnit) return null;
  return <div className="space-y-1 rounded-lg border border-border/60 p-3 text-sm" data-testid="text-product-packaging">
    <p><span className="text-muted-foreground">{L("التعبئة: ", "Packaging: ")}</span><bdi>{packLabel || L("غير معروفة", "Unknown")}</bdi>
      {packQuantity != null && <span>{L(` · ${packQuantity} قطعة في العبوة`, ` · ${packQuantity} items per box / pack`)}</span>}</p>
    <p className="text-xs text-muted-foreground">{L("وحدة حساب الكمية: ", "Quantity accounting unit: ")}<bdi>{salesUnit || L("غير معروفة", "Unknown")}</bdi>
      {L(" · لا تحويل تلقائي بين القطع والعلب والحزم.", " · No automatic item / box / pack conversion.")}</p>
  </div>;
}
