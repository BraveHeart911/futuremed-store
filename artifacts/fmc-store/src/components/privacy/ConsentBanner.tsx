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
  return (
    <div role="region" aria-label={L("الخصوصية", "Privacy")} data-testid="banner-consent"
      className="fixed inset-x-3 bottom-[calc(76px+env(safe-area-inset-bottom))] z-40 mx-auto max-w-xl rounded-2xl border bg-card p-4 text-sm shadow-lg md:bottom-4">
      <p className="text-muted-foreground">{L(
        "نستخدم إحصاءات مجمعة بلا بيانات شخصية أو عنوان IP لتحسين المتجر، وفق نظام حماية البيانات الشخصية. يمكنك الرفض دون أن يتأثر التسوق.",
        "We use aggregated statistics without personal data or IP addresses to improve the store, in line with the Saudi PDPL. You can decline without affecting shopping.")}</p>
      <div className="mt-3 flex gap-2">
        <button onClick={() => choose(true)} data-testid="button-consent-accept" className="h-9 flex-1 rounded-full bg-primary px-4 font-semibold text-primary-foreground">{L("موافق", "Accept")}</button>
        <button onClick={() => choose(false)} data-testid="button-consent-decline" className="h-9 flex-1 rounded-full border px-4 font-semibold">{L("رفض", "Decline")}</button>
      </div>
    </div>
  );
}
