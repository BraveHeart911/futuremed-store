import type { ReactNode } from "react";

/**
 * Saudi Riyal symbol (U+20C1). Path data from the public-domain reproduction of the SAMA design
 * (Wikimedia Commons "Saudi_Riyal_Symbol.svg"), used because most installed fonts lack the U+20C1 glyph.
 * Inherits text colour; never an emoji or a hand-drawn approximation.
 */
export function RiyalSymbol({ className = "" }: { className?: string }) {
  return (
    <svg role="img" aria-label="ريال سعودي / Saudi Riyal" viewBox="0 0 1124.14 1256.39" fill="currentColor"
      className={`inline-block h-[0.85em] w-auto shrink-0 align-[-0.08em] ${className}`} data-currency="SAR">
      <path d="M699.62,1113.02h0c-20.06,44.48-33.32,92.75-38.4,143.37l424.51-90.24c20.06-44.47,33.31-92.75,38.4-143.37l-424.51,90.24Z" />
      <path d="M1085.73,895.8c20.06-44.47,33.32-92.75,38.4-143.37l-330.68,70.33v-135.2l292.27-62.11c20.06-44.47,33.32-92.75,38.4-143.37l-330.68,70.27V66.13c-50.67,28.45-95.67,66.32-132.25,110.99v403.35l-132.25,28.11V0c-50.67,28.44-95.67,66.32-132.25,110.99v525.69l-295.91,62.88c-20.06,44.47-33.33,92.75-38.42,143.37l334.33-71.05v170.26l-358.3,76.14c-20.06,44.47-33.32,92.75-38.4,143.37l375.04-79.7c30.53-6.35,56.77-24.4,73.83-49.24l68.78-101.97v-.02c7.14-10.55,11.3-23.27,11.3-36.97v-149.98l132.25-28.11v270.4l424.53-90.28Z" />
    </svg>
  );
}

export function formatAmount(amount: number): string {
  return new Intl.NumberFormat("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(amount);
}

/** Symbol always precedes the amount, in both Arabic and English layouts. */
export function formatSAR(amount: number): ReactNode {
  return (
    <bdi dir="ltr" className="inline-flex items-baseline gap-1 whitespace-nowrap tabular-nums">
      <RiyalSymbol />
      <span>{formatAmount(amount)}</span>
    </bdi>
  );
}
