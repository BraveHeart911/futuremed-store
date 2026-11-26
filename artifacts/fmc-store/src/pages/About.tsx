import { Link } from "wouter";
import { useListCategories } from "@workspace/api-client-react";
import { Wrench, Calculator, Headset } from "lucide-react";
import { PageHeader } from "@/components/PageHeader";
import { CategoryGrid } from "@/components/home/CategorySection";
import { SectionHeader, StatusPill } from "@/components/store/kit";
import { useMaintenanceSystems } from "@/components/store/MaintenancePanel";
import { useL } from "@/lib/l";

/**
 * About: limited to what the company verifiably does on this platform (catalogue scope and approved maintenance scope).
 * Founding story, certifications and partnership claims are left out until the owner supplies approved text.
 */
export default function About() {
  const L = useL();
  const categories = useListCategories();
  const systems = useMaintenanceSystems();
  return (
    <div>
      <PageHeader eyebrow="About Future Med Company"
        title={L("شركة مستقبل الطب التجارية", "Future Med Company")}
        lead={L("شركة سعودية متخصصة في مستهلكات أجهزة الليزر الطبية وملحقاتها وقطع غيارها، وفي صيانة الأجهزة المدعومة، للعيادات ومراكز التجميل.",
          "A Saudi company specialising in consumables, accessories and parts for medical laser systems, and in maintenance of supported systems, for clinics and aesthetic centres.")} />

      <section className="py-12 md:py-16">
        <div className="fm-container">
          <SectionHeader overline="What we supply" title={L("ما نورّده", "What we supply")} />
          <CategoryGrid categories={categories.data} isLoading={categories.isLoading} />
        </div>
      </section>

      <section className="border-y bg-[hsl(var(--secondary))] py-12 md:py-16">
        <div className="fm-container grid gap-8 lg:grid-cols-2 lg:gap-14">
          <SectionHeader overline="What we service" className="mb-0" title={L("ما نصونه", "What we service")}
            lead={L("نطاق الصيانة المعتمد حاليًا. تُضاف الأنظمة الأخرى عند إطلاق خدمتها.", "The maintenance scope approved today. Other systems are added when their service launches.")} />
          <ul className="divide-y overflow-hidden rounded-2xl border bg-white">
            {systems.map((s) => (
              <li key={s.id} className="flex items-center justify-between gap-4 p-4 sm:p-5">
                <span><span className="fm-num block text-[11px] text-muted-foreground" dir="ltr" style={{ textAlign: "start" }}>{s.brand}</span><span className="font-display font-semibold">{s.name}</span></span>
                {s.available ? <StatusPill kind="available">{L("متاحة", "Available")}</StatusPill> : <StatusPill kind="soon">{L("قريبًا", "Coming soon")}</StatusPill>}
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="py-12 md:py-16">
        <div className="fm-container">
          <SectionHeader overline="Get in touch" title={L("ابدأ من هنا", "Start here")} />
          <div className="grid gap-3 sm:grid-cols-3">
            {[
              { href: "/maintenance", icon: Wrench, t: L("طلب صيانة", "Request service") },
              { href: "/quote", icon: Calculator, t: L("طلب تسعيرة", "Request a quote") },
              { href: "/contact", icon: Headset, t: L("الدعم الفني والتواصل", "Technical support & contact") },
            ].map((x) => (
              <Link key={x.href} href={x.href} className="group flex items-center gap-3 rounded-2xl border bg-white p-5 font-semibold transition-colors hover:border-primary/50">
                <span className="grid h-10 w-10 place-items-center rounded-[10px] bg-secondary text-primary group-hover:bg-primary group-hover:text-primary-foreground"><x.icon className="h-5 w-5" /></span>{x.t}
              </Link>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
