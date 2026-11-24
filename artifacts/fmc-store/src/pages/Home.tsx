import { Link } from "wouter";
import { ShieldCheck, Wrench, FileText, PackageSearch, ArrowLeft, ArrowRight } from "lucide-react";
import { useListProducts, useListActiveOffers, useListCategories } from "@workspace/api-client-react";
import { Skeleton } from "@/components/ui/skeleton";
import { HeroSection } from "@/components/home/HeroSection";
import { CategorySection } from "@/components/home/CategorySection";
import { ProductCard } from "@/components/ProductCard";
import { OfferCard } from "@/pages/Offers";
import { useI18n } from "@/lib/i18n";
import { useL } from "@/lib/l";

export default function Home() {
  const { dir } = useI18n();
  const L = useL();
  const Arrow = dir === "rtl" ? ArrowLeft : ArrowRight;
  const offers = useListActiveOffers();
  const featured = useListProducts({ featured: true, limit: 8 });
  const categories = useListCategories();

  const pillars = [
    { icon: ShieldCheck, t: L("قطع موثّقة المصدر", "Verified sourcing"), d: L("كل قطعة مرتبطة برقم SKU واضح وبيانات توافق.", "Every part listed with a clear SKU and compatibility data.") },
    { icon: Wrench, t: L("صيانة متخصصة", "Specialist maintenance"), d: L("صيانة أجهزة Candela Gentle و Lutronic Spectra.", "Service for Candela Gentle and Lutronic Spectra systems.") },
    { icon: FileText, t: L("فواتير للعيادات", "Clinic invoicing"), d: L("اطلب فاتورة مبدئية لطلبك مباشرة.", "Request a proforma for your order directly.") },
  ];

  return (
    <div className="flex flex-col">
      <HeroSection />

      <section className="border-b bg-card">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x rtl:md:divide-x-reverse">
          {pillars.map((p) => (
            <div key={p.t} className="flex items-start gap-4 py-6 md:px-6 first:md:ps-0">
              <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-secondary text-primary"><p.icon className="h-5 w-5" /></span>
              <div>
                <h3 className="font-display font-semibold">{p.t}</h3>
                <p className="mt-1 text-sm text-muted-foreground leading-relaxed">{p.d}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      <CategorySection categories={categories.data} isLoading={categories.isLoading} />

      {(offers.isLoading || (offers.data && offers.data.length > 0)) && (
        <section className="py-14 md:py-20 bg-secondary/40">
          <div className="mx-auto max-w-7xl px-4 sm:px-6">
            <div className="mb-8 flex items-end justify-between">
              <div><div className="fm-rule mb-3" /><h2 className="font-display text-2xl md:text-4xl font-bold">{L("العروض الحالية", "Current offers")}</h2></div>
              <Link href="/offers" className="text-sm font-medium text-primary hover:underline" data-testid="link-all-offers">{L("كل العروض", "All offers")}</Link>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {offers.isLoading
                ? Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-72 rounded-2xl" />)
                : offers.data!.slice(0, 3).map((o) => <OfferCard key={o.id} offer={o} />)}
            </div>
          </div>
        </section>
      )}

      <section className="py-14 md:py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          <div className="mb-8 flex items-end justify-between">
            <div><div className="fm-rule mb-3" /><h2 className="font-display text-2xl md:text-4xl font-bold">{L("منتجات مميزة", "Featured products")}</h2></div>
            <Link href="/shop" className="text-sm font-medium text-primary hover:underline" data-testid="link-shop-all">{L("عرض الكل", "View all")}</Link>
          </div>
          {featured.isLoading ? (
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">{Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="aspect-[3/4] rounded-2xl" />)}</div>
          ) : featured.data && featured.data.length > 0 ? (
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">{featured.data.map((p) => <ProductCard key={p.id} product={p} />)}</div>
          ) : (
            <Link href="/shop" className="flex items-center justify-between rounded-2xl border border-dashed p-6 hover:bg-secondary/50" data-testid="link-empty-featured">
              <span className="flex items-center gap-3 text-muted-foreground"><PackageSearch className="h-5 w-5" />{L("تصفح كامل الكتالوج", "Browse the full catalogue")}</span>
              <Arrow className="h-4 w-4 text-primary" />
            </Link>
          )}
        </div>
      </section>

      <section className="pb-16 md:pb-24">
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          <div className="relative overflow-hidden rounded-3xl bg-primary text-primary-foreground p-7 md:p-12 grid md:grid-cols-[1.4fr_1fr] gap-8 items-center">
            <div className="absolute inset-0 opacity-[0.07] fm-grid-bg" style={{ filter: "invert(1)" }} />
            <div className="relative">
              <p className="fm-eyebrow opacity-70 mb-3" dir="ltr">SERVICE DESK</p>
              <h2 className="font-display text-2xl md:text-4xl font-bold leading-tight">{L("جهازك يحتاج صيانة؟", "Does your system need service?")}</h2>
              <p className="mt-3 opacity-80 max-w-lg leading-relaxed">{L("نستقبل طلبات صيانة جميع طرازات Candela Gentle وأجهزة Lutronic Spectra.", "We accept service requests for all Candela Gentle models and Lutronic Spectra.")}</p>
            </div>
            <div className="relative flex flex-wrap gap-3 md:justify-end">
              <Link href="/maintenance" className="inline-flex h-12 items-center gap-2 rounded-full bg-primary-foreground px-6 font-semibold text-primary" data-testid="link-home-maintenance">
                <Wrench className="h-4 w-4" />{L("اطلب الصيانة", "Request service")}
              </Link>
              <Link href="/quote" className="inline-flex h-12 items-center rounded-full border border-primary-foreground/40 px-6 font-medium" data-testid="link-home-quote">{L("طلب تسعيرة", "Request a quote")}</Link>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
