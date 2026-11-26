import { Link } from "wouter";
import { FileText, Tag, Headset, Wrench, ArrowLeft, ArrowRight } from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { useL } from "@/lib/l";

/**
 * Service rail directly under the hero: the four service entry points as one connected strip.
 * Phones: four app-style shortcuts in a single row. Tablet/desktop: one segmented bar with a line of context each.
 */
export function QuickServices({ linkless = false }: { linkless?: boolean }) {
  const L = useL();
  const { dir } = useI18n();
  const Arrow = dir === "rtl" ? ArrowLeft : ArrowRight;
  const items = [
    { href: "/maintenance", icon: Wrench, t: L("طلب صيانة", "Request maintenance"), d: L("Candela Gentle وLutronic Spectra", "Candela Gentle and Lutronic Spectra"), id: "maintenance" },
    { href: "/invoice-request", icon: FileText, t: L("طلب فاتورة", "Request an invoice"), d: L("فاتورة مبدئية لطلبك", "A proforma for your order"), id: "invoice" },
    { href: "/offers", icon: Tag, t: L("العروض", "Offers"), d: L("العروض السارية حاليًا", "Offers running now"), id: "offers" },
    { href: "/contact", icon: Headset, t: L("الدعم الفني", "Technical support"), d: L("تواصل مع فريقنا", "Reach our team"), id: "support" },
  ];
  return (
    <section className="relative z-10 border-b bg-white md:border-b-0 md:bg-transparent" aria-label={L("الخدمات", "Services")} data-testid="section-services">
      <div className="fm-container md:-mt-px md:pt-0">
        <ul className="grid grid-cols-4 md:overflow-hidden md:rounded-b-2xl md:border md:border-t-0 md:bg-white md:shadow-[var(--shadow-md)]">
          {items.map((it) => {
            const inner = (
              <>
                <span className="grid h-11 w-11 shrink-0 place-items-center rounded-[14px] bg-secondary text-primary transition-colors group-hover:bg-primary group-hover:text-primary-foreground md:h-10 md:w-10 md:rounded-[10px]">
                  <it.icon className="h-5 w-5 md:h-[18px] md:w-[18px]" />
                </span>
                <span className="min-w-0 text-center md:flex-1 md:text-start">
                  <span className="block text-[11.5px] font-semibold leading-tight min-[380px]:text-[12.5px] md:text-[14.5px]">{it.t}</span>
                  <span className="mt-1 hidden truncate text-xs text-muted-foreground md:block">{it.d}</span>
                </span>
                <Arrow className="hidden h-4 w-4 shrink-0 text-primary/40 transition-transform group-hover:text-primary lg:block" />
              </>
            );
            const cls = "group flex h-full flex-col items-center gap-1.5 px-1 py-3 md:min-h-[5rem] md:flex-row md:gap-3 md:px-5 md:py-4";
            return (
              <li key={it.id} className="min-w-0 md:border-e md:last:border-e-0">
                {linkless ? <div className={cls}>{inner}</div> : (
                  <Link href={it.href} className={`${cls} transition-colors hover:bg-[hsl(var(--background))] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring`} data-testid={`link-quick-${it.id}`}>{inner}</Link>
                )}
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}
