import { useQuery } from "@tanstack/react-query";
import { apiBase } from "@/lib/l";

/** Mirrors the server's CheckoutQuote. All amounts are computed server-side; the client never prices anything. */
export type QuoteLine = { cartItemId: number; displayName: string; quantity: number; price: number; subtotal: number; discount: number;
  vatRate: number; vatAmount: number; lineTotal: number; priceTaxInclusion: string; taxSetupRequired: boolean };
export type CheckoutQuote = { lines: QuoteLine[]; subtotal: number; discountTotal: number; taxableBase: number; vatTotal: number;
  exclusiveVat: number; includedVat: number; shipping: number | null; total: number; couponError: string | null;
  taxSetupRequired: boolean; canSubmit: boolean };

export const quoteKey = (sessionId: string, codes: string[]) => ["/api/checkout/quote", sessionId, codes.join(",")] as const;

export function useCheckoutQuote(sessionId: string, codes: string[], cartVersion: unknown) {
  return useQuery({
    queryKey: [...quoteKey(sessionId, codes), cartVersion],
    queryFn: async () => {
      const r = await fetch(`${apiBase}/api/checkout/quote`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ sessionId, couponCodes: codes }) });
      if (!r.ok) throw new Error(String(r.status));
      return (await r.json()) as CheckoutQuote;
    },
    enabled: !!sessionId,
  });
}

/** Distinct VAT rates on the quote's lines, for the "VAT (15%)" label. Undecided lines are excluded. */
export const vatRatesLabel = (q: CheckoutQuote) => [...new Set(q.lines.filter(l => !l.taxSetupRequired).map(l => l.vatRate))].sort((a, b) => a - b).map(r => `${r}%`).join(" / ") || "0%";
