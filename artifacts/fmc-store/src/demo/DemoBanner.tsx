import { useL } from "@/lib/l";

/** Slim notice shown only in the clickable demo build. */
export function DemoBanner() {
  const L = useL();
  return (
    <div className="relative z-[60] bg-[hsl(var(--signal))] px-3 py-1.5 text-center text-[12px] font-semibold leading-5 text-white" data-testid="banner-demo">
      {L("نسخة تجريبية: أسعار ومنتجات للعرض فقط، والطلبات لا تُرسل إلى أي جهة.", "Demo version: sample prices and products. Orders are not sent anywhere.")}
    </div>
  );
}
