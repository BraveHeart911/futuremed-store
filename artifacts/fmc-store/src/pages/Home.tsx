import { Link } from "wouter";
import { PackageSearch } from "lucide-react";
import { useListProducts, useListActiveOffers, useListCategories } from "@workspace/api-client-react";
import { Skeleton } from "@/components/ui/skeleton";
import { HeroSection } from "@/components/home/HeroSection";
import { QuickServices } from "@/components/home/QuickServices";
import { CategorySection, SectionHeading } from "@/components/home/CategorySection";
import { ProductCard } from "@/components/ProductCard";
import { OfferCard } from "@/pages/Offers";
import { useL } from "@/lib/l";

/**
 * Home: hero → one quick-service row → one category area → real public offers/products only.
 * No repeated maintenance banner and no duplicated product grids.
 */
export default function Home() {
  const L = useL();
  const offers = useListActiveOffers();
  const products = useListProducts({ limit: 8 });
  const categories = useListCategories();
  const hasOffers = !!offers.data && offers.data.length > 0;

  return (
    <div className="flex flex-col">
      <HeroSection />
      <QuickServices />
      <CategorySection categories={categories.data} isLoading={categories.isLoading} />

      {hasOffers && (
        <section className="py-6 md:py-9 bg-secondary/40">
          <div className="mx-auto max-w-7xl px-4 sm:px-6">
            <SectionHeading title={L("العروض الحالية", "Current offers")} action={<Link href="/offers" className="text-sm font-medium text-primary hover:underline" data-testid="link-all-offers">{L("كل العروض", "All offers")}</Link>} />
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4">
              {offers.data!.slice(0, 3).map((o) => <OfferCard key={o.id} offer={o} />)}
            </div>
          </div>
        </section>
      )}

      <section className="py-6 md:py-9">
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          <SectionHeading title={L("المنتجات", "Products")} action={products.data && products.data.length > 0 ? <Link href="/shop" className="text-sm font-medium text-primary hover:underline" data-testid="link-shop-all">{L("عرض الكل", "View all")}</Link> : null} />
          {products.isLoading ? (
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">{Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="aspect-[3/4] rounded-2xl" />)}</div>
          ) : products.data && products.data.length > 0 ? (
            <div className="grid grid-cols-1 min-[340px]:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-4">{products.data.map((p) => <ProductCard key={p.id} product={p} />)}</div>
          ) : (
            <div className="flex items-start gap-3 rounded-2xl border border-dashed bg-white p-4 text-sm text-muted-foreground md:p-5" data-testid="status-home-no-products">
              <PackageSearch className="mt-0.5 h-5 w-5 shrink-0 text-primary" />
              <p>{L("لا توجد منتجات منشورة حاليًا. نعمل على إضافة الكتالوج — يمكنك طلب تسعيرة أو التواصل مع الدعم الفني.", "No products are published yet. The catalogue is being prepared — you can request a quote or contact technical support.")}{" "}
                <Link href="/quote" className="font-medium text-primary hover:underline" data-testid="link-home-quote">{L("طلب تسعيرة", "Request a quote")}</Link>
              </p>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
