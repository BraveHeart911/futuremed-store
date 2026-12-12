import { useState } from "react";
import { useI18n } from "@/lib/i18n";
import { RecentlyViewed } from "@/components/store/RecentlyViewed";
import { Link } from "wouter";
import { useCatalogProducts as useListProducts, useCatalogCategories as useListCategories } from "@/lib/catalog-hooks";
import { BadgeCheck, FileText, Globe2, Headset, ReceiptText, ShieldCheck, Wrench } from "lucide-react";
import { useListActiveOffers, type Product } from "@workspace/api-client-react";
import { Skeleton } from "@/components/ui/skeleton";
import { HeroSection } from "@/components/home/HeroSection";
import { QuickServices } from "@/components/home/QuickServices";
import { CategorySection, storeTiles } from "@/components/home/CategorySection";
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
  const products = useListProducts({ limit: 50 });
  const categories = useListCategories();
  const hasOffers = !!offers.data && offers.data.length > 0;
  const hasProducts = !!products.data && products.data.length > 0;

  return (
    <div className="flex flex-col">
      <HeroSection />
      <QuickServices />
      <BrandStrip />
      <CategorySection categories={categories.data} isLoading={categories.isLoading} />

      {products.isLoading ? (
        <section className="pb-12 md:pb-20"><div className="fm-container grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">{Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="aspect-[3/4] rounded-2xl" />)}</div></section>
      ) : hasProducts ? (
        <ProductShowcase products={products.data!} categories={categories.data} />
      ) : (
        <div className="fm-container pb-6 md:pb-10" data-testid="status-home-catalog-empty">
          <p className="rounded-xl border border-dashed bg-white px-4 py-3 text-sm text-muted-foreground">
            {products.isError
              ? L("تعذّر تحميل المنتجات حاليًا.", "Products could not be loaded right now.")
              : L("لا توجد منتجات منشورة حاليًا. الكتالوج قيد التجهيز.", "No products are published yet. The catalogue is being prepared.")}
          </p>
        </div>
      )}

      <RecentlyViewed className="pb-12 md:pb-20" />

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

      <OrderBand />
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
    <section className="bg-[hsl(var(--secondary))] py-12 md:py-20" aria-labelledby="home-how">
      <div className="fm-container">
        <div className="mb-6 max-w-2xl md:mb-10">
          <p className="fm-kicker">{L("لماذا مستقبل الطب", "Why Future Med")}</p>
          <h2 id="home-how" className="mt-2 font-display text-[1.5rem] font-bold leading-tight md:text-[2.1rem]">{L("شريك تقني للعيادات، لا مجرد متجر", "A technical partner for clinics, not just a shop")}</h2>
        </div>
        <ul className="grid grid-cols-2 gap-2.5 md:gap-4 lg:grid-cols-3">
          {items.map((it, i) => (
            <li key={it.t} className="group relative flex flex-col gap-3 rounded-2xl border border-border/70 bg-white p-3.5 transition-shadow hover:shadow-[var(--shadow-md)] sm:flex-row sm:gap-4 md:p-6">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[hsl(var(--brand-deep))] text-[hsl(var(--brand-mint))] md:h-12 md:w-12">
                <it.icon className="h-5 w-5" strokeWidth={1.75} />
              </span>
              <span className="min-w-0">
                <span className="fm-num block text-[10.5px] font-semibold text-primary/60" dir="ltr">{String(i + 1).padStart(2, "0")}</span>
                <span className="mt-0.5 block text-[13.5px] font-semibold leading-snug md:text-[15.5px]">{it.t}</span>
                <span className="mt-1 block text-[12px] leading-5 text-muted-foreground md:text-[13.5px] md:leading-6">{it.d}</span>
              </span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

/** Brands the catalogue actually carries; each one is a plain name search, never a claim of partnership. */
function BrandStrip() {
  const L = useL();
  const brands = [
    { k: "Candela", d: L("GentleLase · GentleMax · GentleYAG", "GentleLase · GentleMax · GentleYAG") },
    { k: "Lutronic", d: L("Clarity II · Spectra", "Clarity II · Spectra") },
    { k: "NOIR", d: L("نظارات حماية الليزر", "Laser safety eyewear") },
  ];
  return (
    <section className="pt-8 md:pt-12" aria-labelledby="home-brands">
      <div className="fm-container">
        <div className="flex flex-col gap-3 rounded-2xl border border-border/80 bg-white p-3 sm:p-4 md:flex-row md:items-center md:gap-6 md:px-6">
          <h2 id="home-brands" className="shrink-0 px-1 text-[13px] font-semibold text-muted-foreground md:w-44">{L("تسوّق حسب العلامة", "Shop by brand")}</h2>
          <ul className="grid flex-1 grid-cols-3 gap-2 md:gap-3">
            {brands.map((b) => (
              <li key={b.k} className="min-w-0">
                <Link href={`/shop?search=${encodeURIComponent(b.k)}`} data-testid={`link-brand-${b.k.toLowerCase()}`}
                  className="group flex h-full flex-col items-center justify-center rounded-xl border border-transparent bg-[hsl(var(--background))] px-2 py-3 text-center transition-colors hover:border-primary/30 hover:bg-white md:py-4">
                  <span dir="ltr" className="font-display text-[15px] font-bold uppercase tracking-[0.14em] text-foreground/80 transition-colors group-hover:text-primary sm:text-lg md:text-xl">{b.k}</span>
                  <span className="mt-1 line-clamp-1 hidden text-[11px] text-muted-foreground sm:block"><bdi>{b.d}</bdi></span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}

/** How ordering works today: guest order, unpaid until our team confirms; proforma for clinic approval. */
function OrderBand() {
  const L = useL();
  const steps = [
    { t: L("اختر المنتجات", "Pick your products"), d: L("بأسعار واضحة قبل الضريبة وبعدها.", "With clear prices before and after VAT.") },
    { t: L("أرسل الطلب كضيف", "Send the order as a guest"), d: L("دون حساب ودون دفع إلكتروني الآن.", "No account and no online payment needed now.") },
    { t: L("يتواصل معك فريقنا", "Our team contacts you"), d: L("لتأكيد الطلب والدفع والتوصيل.", "To confirm the order, payment and delivery.") },
  ];
  return (
    <section className="pb-12 md:pb-20" aria-labelledby="home-order">
      <div className="fm-container">
        <div className="fm-hero relative isolate overflow-hidden rounded-3xl px-5 py-8 sm:px-8 md:px-12 md:py-14">
          <div className="fm-hero-glow" aria-hidden="true" />
          <div className="grid gap-8 lg:grid-cols-[1.1fr_1fr] lg:items-center lg:gap-14">
            <div>
              <p className="fm-hero-badge"><span className="fm-hero-dot" aria-hidden="true" />{L("للعيادات ومراكز التجميل", "For clinics and aesthetic centres")}</p>
              <h2 id="home-order" className="mt-4 font-display text-[1.6rem] font-bold leading-tight text-white md:text-[2.3rem]">
                {L("تجهّز طلبًا لعيادتك؟", "Preparing an order for your clinic?")}
              </h2>
              <p className="mt-3 max-w-lg text-[14.5px] leading-7 text-white/70 md:text-base">
                {L("اطلب فاتورة مبدئية لاعتمادها داخليًا قبل الدفع، أو تحدّث مع فريقنا الفني لاختيار القطعة المناسبة لجهازك.",
                  "Request a proforma for internal approval before you pay, or talk to our technical team to pick the right part for your device.")}
              </p>
              <div className="mt-6 flex flex-wrap gap-2.5">
                <Link href="/invoice-request" className="fm-btn fm-btn-light" data-testid="link-band-invoice"><FileText className="h-[18px] w-[18px]" />{L("طلب فاتورة مبدئية", "Request a proforma")}</Link>
                <Link href="/contact" className="fm-btn fm-btn-ghost-light" data-testid="link-band-contact"><Headset className="h-[18px] w-[18px]" />{L("تحدّث مع فريقنا", "Talk to our team")}</Link>
              </div>
            </div>
            <ol className="relative grid gap-3">
              {steps.map((st, i) => (
                <li key={st.t} className="flex items-center gap-4 rounded-2xl border border-white/10 bg-white/[.04] p-4 backdrop-blur-sm">
                  <span className="fm-num grid h-11 w-11 shrink-0 place-items-center rounded-full border border-[hsl(var(--brand-mint))]/40 text-sm font-semibold text-[hsl(var(--brand-mint))]" dir="ltr">{String(i + 1).padStart(2, "0")}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-[15px] font-semibold text-white">{st.t}</span>
                    <span className="mt-0.5 block text-[13px] text-white/60">{st.d}</span>
                  </span>
                </li>
              ))}
            </ol>
          </div>
        </div>
      </div>
    </section>
  );
}

/** Published products with one-tap category tabs: a swipe rail on phones, a 4-column grid on desktop. */
function ProductShowcase({ products, categories }: { products: Product[]; categories?: Parameters<typeof storeTiles>[0] }) {
  const L = useL();
  const { lang } = useI18n();
  const [tab, setTab] = useState<number | "all">("all");
  const tabs = storeTiles(categories).filter((t) => t.id != null && products.some((p) => p.categoryId === t.id));
  const list = (tab === "all" ? [...products].sort((a, b) => Number(!!b.featured) - Number(!!a.featured)) : products.filter((p) => p.categoryId === tab)).slice(0, 8);
  const chip = (on: boolean) => `shrink-0 rounded-full border px-3.5 py-2 text-[13px] font-semibold transition-colors ${on ? "border-primary bg-primary text-primary-foreground" : "bg-white text-foreground/80 hover:border-primary/40 hover:text-primary"}`;
  return (
    <section className="pb-12 md:pb-20" aria-labelledby="home-products">
      <div className="fm-container">
        <SectionHeader overline="Products" id="home-products" title={L("منتجات مختارة لعيادتك", "Picked for your clinic")}
          lead={L("قطع ومستهلكات أصلية المواصفات، بسعر واضح قبل الضريبة وبعدها.", "Genuine-spec parts and consumables, priced clearly before and after VAT.")}
          action={<Link href={tab === "all" ? "/shop" : `/shop?categoryId=${tab}`} className="fm-btn fm-btn-outline h-10 min-h-0 text-sm" data-testid="link-shop-all">{L("عرض الكل", "View all")}</Link>} />
        <div className="fm-rail mb-4 !grid-flow-col !auto-cols-max md:mb-6" role="tablist" aria-label={L("تصفية حسب الفئة", "Filter by category")}>
          <button role="tab" aria-selected={tab === "all"} onClick={() => setTab("all")} className={chip(tab === "all")} data-testid="tab-products-all">{L("الكل", "All")}</button>
          {tabs.map((t) => (
            <button key={t.key} role="tab" aria-selected={tab === t.id} onClick={() => setTab(t.id!)} className={chip(tab === t.id)} data-testid={`tab-products-${t.id}`}>
              {lang === "ar" ? t.nameAr : t.nameEn}
            </button>
          ))}
        </div>
        <ul key={String(tab)} className="fm-rail fm-fade-in auto-cols-[46%] min-[480px]:auto-cols-[38%] md:mx-0 md:grid md:grid-flow-row md:grid-cols-3 md:px-0 md:overflow-visible lg:grid-cols-4 md:gap-4">
          {list.map((p) => <li key={p.id} className="min-w-0"><ProductCard product={p} /></li>)}
        </ul>
      </div>
    </section>
  );
}
