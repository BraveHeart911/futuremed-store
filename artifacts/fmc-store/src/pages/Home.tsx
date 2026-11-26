import { Link } from "wouter";
import { BadgeCheck, FileText, Globe2, ReceiptText, ShieldCheck, Wrench } from "lucide-react";
import { useListProducts, useListActiveOffers, useListCategories } from "@workspace/api-client-react";
import { Skeleton } from "@/components/ui/skeleton";
import { HeroSection } from "@/components/home/HeroSection";
import { QuickServices } from "@/components/home/QuickServices";
import { CategorySection } from "@/components/home/CategorySection";
import { MaintenanceShowcase } from "@/components/home/MaintenanceShowcase";
import { ProductCard } from "@/components/ProductCard";
import { OfferCard } from "@/pages/Offers";
import { SectionHeader } from "@/components/store/kit";
import { useL } from "@/lib/l";

/**
 * Home, as one commercial journey:
 * film → quick services → categories → published products (only if any) → live offers (only if any)
 * → maintenance → how we work. Nothing is repeated and nothing is shown just to fill space.
 */
export default function Home() {
  const L = useL();
  const offers = useListActiveOffers();
  const products = useListProducts({ limit: 8 });
  const categories = useListCategories();
  const hasOffers = !!offers.data && offers.data.length > 0;
  const hasProducts = !!products.data && products.data.length > 0;

  return (
    <div className="flex flex-col">
      <HeroSection />
      <QuickServices />
      <CategorySection categories={categories.data} isLoading={categories.isLoading} />

      {products.isLoading ? (
        <section className="pb-12 md:pb-20"><div className="fm-container grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">{Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="aspect-[3/4] rounded-2xl" />)}</div></section>
      ) : hasProducts ? (
        <section className="pb-12 md:pb-20" aria-labelledby="home-products">
          <div className="fm-container">
            <SectionHeader overline="Products" id="home-products" title={L("منتجات من المتجر", "From the store")}
              action={<Link href="/shop" className="fm-btn fm-btn-outline h-10 min-h-0 text-sm" data-testid="link-shop-all">{L("عرض الكل", "View all")}</Link>} />
            <ul className="grid grid-cols-2 gap-2.5 sm:gap-4 md:grid-cols-3 lg:grid-cols-4">{products.data!.map((p) => <li key={p.id} className="min-w-0"><ProductCard product={p} /></li>)}</ul>
          </div>
        </section>
      ) : (
        <div className="fm-container pb-6 md:pb-10" data-testid="status-home-catalog-empty">
          <p className="rounded-xl border border-dashed bg-white px-4 py-3 text-sm text-muted-foreground">
            {products.isError
              ? L("تعذّر تحميل المنتجات حاليًا.", "Products could not be loaded right now.")
              : L("لا توجد منتجات منشورة حاليًا. الكتالوج قيد التجهيز.", "No products are published yet. The catalogue is being prepared.")}
            {" "}<Link href="/quote" className="fm-link">{L("اطلب تسعيرة", "Request a quote")}</Link>
          </p>
        </div>
      )}

      {hasOffers && (
        <section className="pb-12 md:pb-20" aria-labelledby="home-offers">
          <div className="fm-container">
            <SectionHeader overline="Offers" id="home-offers" title={L("العروض الحالية", "Current offers")}
              action={<Link href="/offers" className="fm-btn fm-btn-outline h-10 min-h-0 text-sm" data-testid="link-all-offers">{L("كل العروض", "All offers")}</Link>} />
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 lg:grid-cols-3">
              {offers.data!.slice(0, 3).map((o) => <OfferCard key={o.id} offer={o} />)}
            </div>
          </div>
        </section>
      )}

      <MaintenanceShowcase />
      <HowWeWork />
    </div>
  );
}

/** Credibility built only from what the platform actually does today: one compact strip, no filler heading. */
function HowWeWork() {
  const L = useL();
  const items = [
    { icon: BadgeCheck, t: L("تخصص في أجهزة الليزر الطبية", "Medical lasers only"), d: L("مستهلكات وملحقات وقطع وصيانة لأجهزة الليزر، لا كتالوج عام.", "Consumables, accessories, parts and service for laser systems, not a general catalogue.") },
    { icon: ReceiptText, t: L("أسعار واضحة بالريال", "Clear riyal pricing"), d: L("السعر قبل الضريبة ونسبة الضريبة ظاهرة قبل الطلب.", "Pre-VAT price and VAT rate shown before you order.") },
    { icon: FileText, t: L("فاتورة مبدئية", "Proforma invoices"), d: L("اطلب فاتورة مبدئية لاعتمادها في عيادتك.", "Request a proforma for approval in your clinic.") },
    { icon: ShieldCheck, t: L("طلب كضيف", "Guest ordering"), d: L("لا حاجة لحساب لتصفح المتجر أو إرسال الطلب.", "No account needed to browse or send an order.") },
    { icon: Globe2, t: L("عربي وإنجليزي", "Arabic and English"), d: L("المتجر والمستندات باللغتين.", "Store and documents in both languages.") },
    { icon: Wrench, t: L("صيانة عبر فريقنا الفني", "Service by our team"), d: L("يستلم فريقنا الفني الطلب ويتواصل معك مباشرة.", "Our technical team receives your request and contacts you.") },
  ];
  return (
    <section className="py-10 md:py-16" aria-label={L("كيف نعمل مع العيادات", "How we work with clinics")}>
      <div className="fm-container">
        <ul className="grid grid-cols-2 gap-px overflow-hidden rounded-2xl border bg-border md:grid-cols-3 xl:grid-cols-6">
          {items.map((it) => (
            <li key={it.t} className="bg-white p-4 md:p-5">
              <it.icon className="h-5 w-5 text-primary" strokeWidth={1.75} />
              <p className="mt-2.5 text-[13.5px] font-semibold leading-snug md:text-sm">{it.t}</p>
              <p className="mt-1 text-[12px] leading-5 text-muted-foreground md:text-[12.5px]">{it.d}</p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
