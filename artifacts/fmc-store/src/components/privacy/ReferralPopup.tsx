import { useEffect, useState } from "react";
import { useLocation, Link } from "wouter";
import { X } from "lucide-react";
import { apiBase, useL } from "@/lib/l";

const KEY = "fmc_referral_popup_seen";
const THIRTY_DAYS = 30 * 24 * 60 * 60 * 1000;

/** Subtle, dismissible, at most once per 30 days per browser; never on cart/checkout; only when the programme is live. */
export function ReferralPopup() {
  const L = useL();
  const [location] = useLocation();
  const [program, setProgram] = useState<{ enabled: boolean; rewardSar: number; thresholdSar: number } | null>(null);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const seen = Number(localStorage.getItem(KEY) ?? 0);
    if (Date.now() - seen < THIRTY_DAYS) return;
    fetch(`${apiBase}/api/referral/program`).then(r => (r.ok ? r.json() : null)).then(p => { if (p?.enabled) { setProgram(p); setOpen(true); } }).catch(() => {});
  }, []);
  if (!open || !program || /^\/(cart|checkout)/.test(location)) return null;
  const close = () => { localStorage.setItem(KEY, String(Date.now())); setOpen(false); };
  return (
    <aside data-testid="popup-referral" className="fixed bottom-[calc(76px+env(safe-area-inset-bottom))] end-3 z-30 w-72 rounded-2xl border bg-card p-4 text-sm shadow-lg md:bottom-4">
      <button aria-label={L("إغلاق", "Close")} onClick={close} className="absolute end-2 top-2 p-1 text-muted-foreground"><X className="h-4 w-4" /></button>
      <p className="font-semibold">{L("برنامج الإحالات", "Referral programme")}</p>
      <p className="mt-1 text-muted-foreground">{L(`احصل على رصيد ${program.rewardSar} ريال عندما تصل شركة أحلتها إلى ${program.thresholdSar} ريال من المشتريات المدفوعة.`, `Earn SAR ${program.rewardSar} credit when a company you refer reaches SAR ${program.thresholdSar} in paid purchases.`)}</p>
      <Link href="/referrals" onClick={close} className="mt-2 inline-block font-semibold text-primary underline">{L("التفاصيل", "Details")}</Link>
    </aside>
  );
}
