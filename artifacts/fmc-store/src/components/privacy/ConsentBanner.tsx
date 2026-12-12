import { useEffect, useState } from "react";
import { useLocation } from "wouter";
import { consentState, setConsent, track } from "@/lib/analytics";
import { useL } from "@/lib/l";

/** PDPL-aware opt-in. Analytics stay off until the visitor accepts; declining is equally prominent. */
export function ConsentBanner() {
  const L = useL();
  const [location] = useLocation();
  const [state, setState] = useState<string | null>(() => consentState());
  useEffect(() => { track("page_view"); }, [location, state]);
  if (state) return null;
  const choose = (granted: boolean) => { setConsent(granted); setState(granted ? "granted" : "denied"); };
  // Phones: a slim card under the header, so it never covers the bottom bar or a product's sticky "Add to cart".
  // Desktop: a small card in the bottom start corner.
  return (
    <div role="region" aria-label={L("الخصوصية", "Privacy")} data-testid="banner-consent"
      className="fixed inset-x-2 top-[calc(66px+env(safe-area-inset-top))] z-40 mx-auto flex max-w-xl items-center gap-3 rounded-2xl border bg-card/95 p-3 text-[12.5px] shadow-lg backdrop-blur md:inset-x-auto md:bottom-5 md:start-5 md:top-auto md:max-w-sm md:flex-col md:items-stretch md:p-4 md:text-sm">
      <p className="min-w-0 flex-1 leading-5 text-muted-foreground">{L(
        "نستخدم إحصاءات مجمعة بلا بيانات شخصية لتحسين المتجر، وفق نظام حماية البيانات الشخصية.",
        "We use aggregated statistics without personal data to improve the store, in line with the Saudi PDPL.")}</p>
      <div className="flex shrink-0 gap-1.5 md:gap-2">
        <button onClick={() => choose(true)} data-testid="button-consent-accept" className="h-9 rounded-full bg-primary px-3.5 font-semibold text-primary-foreground md:flex-1">{L("موافق", "Accept")}</button>
        <button onClick={() => choose(false)} data-testid="button-consent-decline" className="h-9 rounded-full border px-3.5 font-semibold md:flex-1">{L("رفض", "Decline")}</button>
      </div>
    </div>
  );
}
