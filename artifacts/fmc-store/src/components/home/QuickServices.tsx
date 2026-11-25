import { Link } from "wouter";
import { Wrench, FileText, Tag, Headset, ArrowLeft, ArrowRight } from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { useL } from "@/lib/l";

/** The single quick-service group on the home page (maintenance, invoice, offers, technical support). */
export function QuickServices({ linkless = false }: { linkless?: boolean }) {
  const L = useL();
  const { dir } = useI18n();
  const Arrow = dir === "rtl" ? ArrowLeft : ArrowRight;
  const items = [
    { href: "/maintenance", icon: Wrench, t: L("طلب صيانة", "Request service"), d: L("Candela Gentle و Lutronic Spectra", "Candela Gentle & Lutronic Spectra"), id: "maintenance" },
    { href: "/invoice-request", icon: FileText, t: L("طلب فاتورة", "Request an invoice"), d: L("فاتورة مبدئية لطلبك", "Proforma for your order"), id: "invoice" },
    { href: "/offers", icon: Tag, t: L("العروض", "Offers"), d: L("العروض السارية حاليًا", "Offers currently running"), id: "offers" },
    { href: "/contact", icon: Headset, t: L("الدعم الفني", "Technical support"), d: L("تواصل مع فريقنا", "Contact our team"), id: "support" },
  ];
  return (
    <section className="border-b bg-white" aria-label={L("خدمات سريعة", "Quick services")}>
      <ul className="mx-auto grid max-w-7xl grid-cols-2 gap-2 px-4 py-3 sm:px-6 md:grid-cols-4 md:gap-3 md:py-4">
        {items.map((it) => {
          const inner = (
            <>
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-secondary text-primary"><it.icon className="h-[18px] w-[18px]" /></span>
              <span className="min-w-0 flex-1">
                <span className="block text-[14px] font-semibold leading-tight">{it.t}</span>
                <span className="mt-0.5 hidden truncate text-xs text-muted-foreground min-[400px]:block">{it.d}</span>
              </span>
              <Arrow className="hidden h-4 w-4 shrink-0 text-primary/60 lg:block" />
            </>
          );
          const cls = "flex h-full min-h-[3.5rem] items-center gap-2.5 rounded-xl border border-border/70 px-2.5 py-2 transition-colors";
          return (
            <li key={it.id}>
              {linkless ? <div className={cls}>{inner}</div> : (
                <Link href={it.href} className={`${cls} hover:border-primary/40 hover:bg-secondary/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring`} data-testid={`link-quick-${it.id}`}>{inner}</Link>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
