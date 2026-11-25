import { AlertTriangle } from "lucide-react";
import { formatSAR } from "@/lib/format";
import { useL } from "@/lib/l";
import { vatRatesLabel, type CheckoutQuote } from "@/lib/quote";

/** Shared server-authoritative totals block used by the cart and checkout pages. */
export function TotalsSummary({ quote, itemCount }: { quote: CheckoutQuote; itemCount?: number }) {
  const L = useL();
  const row = (label: string, value: React.ReactNode, testId: string) => (
    <div className="flex justify-between gap-4"><span className="text-muted-foreground">{label}</span><span className="font-medium" data-testid={testId}>{value}</span></div>
  );
  return (
    <div className="space-y-3 text-sm" data-testid="totals-summary">
      {row(`${L("المجموع الفرعي", "Subtotal")}${itemCount != null ? ` (${itemCount})` : ""}`, formatSAR(quote.subtotal), "text-subtotal")}
      {quote.discountTotal > 0 && row(L("الخصم", "Discount"), <>−{formatSAR(quote.discountTotal)}</>, "text-discount")}
      {row(L("المبلغ الخاضع للضريبة", "Taxable amount"), formatSAR(quote.taxableBase), "text-taxable-base")}
      {row(`${L("ضريبة القيمة المضافة", "VAT")} (${vatRatesLabel(quote)})${quote.includedVat > 0 && quote.exclusiveVat === 0 ? L(" — مشمولة", " — included") : quote.exclusiveVat > 0 ? L(" — تُضاف للسعر", " — added to price") : ""}`, formatSAR(quote.vatTotal), "text-vat")}
      {row(L("الشحن", "Shipping"), quote.shipping == null ? L("يُحدد لاحقًا", "To be confirmed") : formatSAR(quote.shipping), "text-shipping")}
      <div className="border-t pt-3 mt-3 flex justify-between items-end">
        <span className="font-bold text-base">{L("الإجمالي", "Total")}</span>
        <span className="font-bold text-2xl text-primary" data-testid="text-total">{formatSAR(quote.total)}</span>
      </div>
      {quote.taxSetupRequired && (
        <p role="alert" className="flex gap-2 rounded-md border border-amber-500/50 bg-amber-500/10 p-3 text-xs text-amber-900" data-testid="text-tax-setup-required">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          {L("بعض المنتجات تحتاج إعداد المعالجة الضريبية من الإدارة قبل إرسال الطلب.", "Some items need their tax treatment set up by the store before an order can be submitted.")}
        </p>
      )}
    </div>
  );
}
