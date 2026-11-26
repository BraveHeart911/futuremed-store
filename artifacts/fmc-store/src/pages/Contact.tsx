import { Link } from "wouter";
import { Wrench, Calculator, FileText, ArrowLeft, ArrowRight } from "lucide-react";
import { PageHeader } from "@/components/PageHeader";
import { useI18n } from "@/lib/i18n";
import { useL } from "@/lib/l";

/**
 * Technical support & contact hub.
 * The previous page showed placeholder phone numbers, e-mails, address and hours, and a message form that sent nothing.
 * Both are removed: every route below creates a real request the Admin team receives. Company contact details are
 * added here once the owner supplies them.
 */
export default function Contact() {
  const L = useL();
  const { dir } = useI18n();
  const Arrow = dir === "rtl" ? ArrowLeft : ArrowRight;
  const routes = [
    { href: "/maintenance", icon: Wrench, t: L("طلب صيانة أو دعم فني", "Maintenance or technical support"), d: L("لأجهزة Candela Gentle وLutronic Spectra. يصل الطلب إلى الفريق الفني مباشرة.", "For Candela Gentle and Lutronic Spectra systems. The request goes straight to the technical team."), testId: "link-contact-maintenance" },
    { href: "/quote", icon: Calculator, t: L("استفسار عن قطعة أو تسعيرة", "Ask about a part or a price"), d: L("اكتب اسم القطعة أو رقمها وطراز الجهاز، وسيعود إليك فريق المبيعات.", "Give the part name or number and the device model; the sales team will come back to you."), testId: "link-contact-quote" },
    { href: "/invoice-request", icon: FileText, t: L("فاتورة لطلب سابق", "Invoice for an existing order"), d: L("اطلب فاتورة مبدئية لطلب أرسلته من هذا المتصفح.", "Request a proforma for an order you sent from this browser."), testId: "link-contact-invoice" },
  ];
  return (
    <div>
      <PageHeader eyebrow="Support & contact" title={L("الدعم الفني والتواصل", "Technical support & contact")}
        lead={L("اختر نوع طلبك ليصل إلى الفريق المختص مباشرة.", "Choose what you need so it reaches the right team directly.")} />
      <div className="fm-container max-w-5xl py-10 md:py-14">
        <ul className="grid gap-3">
          {routes.map((r, i) => (
            <li key={r.href}>
              <Link href={r.href} data-testid={r.testId} className="group flex items-center gap-4 rounded-2xl border bg-white p-5 transition-all hover:border-primary/50 hover:shadow-[var(--shadow-md)] sm:gap-6 sm:p-6">
                <span className="fm-num hidden text-sm font-semibold text-primary sm:block" dir="ltr">{String(i + 1).padStart(2, "0")}</span>
                <span className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-secondary text-primary transition-colors group-hover:bg-primary group-hover:text-primary-foreground"><r.icon className="h-5 w-5" /></span>
                <span className="min-w-0 flex-1">
                  <span className="block font-display text-lg font-semibold">{r.t}</span>
                  <span className="mt-1 block text-sm leading-6 text-muted-foreground">{r.d}</span>
                </span>
                <Arrow className="h-5 w-5 shrink-0 text-primary/60 transition-transform group-hover:translate-x-0.5 rtl:group-hover:-translate-x-0.5" />
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
