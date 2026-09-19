import { Link } from "wouter";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { useListProducts, useListActiveOffers, useListCategories } from "@workspace/api-client-react";
import { formatSAR } from "@/lib/format";
import { useI18n } from "@/lib/i18n";
import { getPrimaryImageUrl } from "@/pages/Shop";
import heroImage from "@assets/hero-cosmetic-laser.jpg";
import heroMobileImage from "/hero-mobile.webp";
import {
  HeartPulse,
  Syringe,
  Microscope,
  Stethoscope,
  Activity,
  Droplets,
  Wind,
  ShieldCheck
} from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";

// Unified professional medical lucide category icons
const CATEGORY_ICONS: Record<number, React.ElementType> = {
  1: Activity, // Laser Machine Spare Parts
  2: Syringe, // Laser Consumables
  3: Wind, // DCD Gas Products
  4: Stethoscope, // Handpieces
  5: Droplets, // Filters
  6: HeartPulse, // Cooling System
  7: Microscope, // Maintenance
  8: ShieldCheck, // Safety
};

export default function Home() {
  const { t, lang } = useI18n();
  const { data: offers, isLoading: isLoadingOffers } = useListActiveOffers();
  const { data: featured, isLoading: isLoadingFeatured } = useListProducts({ featured: true, limit: 4 });
  const { data: categories } = useListCategories();

  return (
    <div className="flex flex-col min-h-screen">
      {/* Premium Cinematic Hero Section */}
      <section className="relative w-full h-[60vh] md:h-[80vh] min-h-[450px] md:min-h-[600px] flex items-center justify-center overflow-hidden bg-black">
        {/* Background Image with Overlay */}
        <div className="absolute inset-0 z-0">
          <picture>
            <source media="(max-width: 767px)" srcSet={heroMobileImage} />
            <img
              src={heroImage}
              alt="Premium Cosmetic Laser Machine"
              className="w-full h-full object-cover opacity-60 mix-blend-overlay"
            />
          </picture>
          <div className="absolute inset-0 bg-gradient-to-r from-black/80 via-black/50 to-transparent dark:from-black/90 dark:via-black/70"></div>
        </div>

        <div className="container relative z-10 px-4 flex flex-col items-start justify-center h-full text-white">
          <div className="max-w-3xl space-y-6">
            <h1 className="text-4xl md:text-6xl lg:text-7xl font-bold tracking-tight leading-tight">
              {t('hero.title')}
            </h1>
            <p className="text-lg md:text-2xl text-gray-200 max-w-2xl font-light">
              {t('hero.subtitle')}
            </p>
            <Link href="/shop">
              <Button size="lg" className="w-full sm:w-auto text-lg px-8 h-14 bg-primary hover:bg-primary/90 text-primary-foreground border-0 shadow-xl transition-transform hover:scale-105">
                {t('hero.cta.shop')}
              </Button>
            </Link>
          </div>
        </div>
      </section>

      {/* Categories Section */}
      <section className="py-24 bg-background">
        <div className="container mx-auto px-4">
          <div className="text-center mb-16">
            <h2 className="text-3xl md:text-4xl font-bold mb-4">{t('shop.categories')}</h2>
            <div className="h-1 w-20 bg-primary mx-auto rounded-full"></div>
          </div>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-6 lg:gap-8">
            {categories?.map((cat) => {
              const Icon = CATEGORY_ICONS[cat.id] || Activity;
              return (
                <Link key={cat.id} href={`/shop?categoryId=${cat.id}`}>
                  <Card className="hover:shadow-lg hover:border-primary/50 transition-all duration-300 cursor-pointer group h-full bg-card">
                    <CardContent className="p-8 flex flex-col items-center text-center gap-6">
                      <div className="p-5 rounded-2xl bg-primary/5 text-primary group-hover:bg-primary group-hover:text-primary-foreground transition-colors duration-300">
                        <Icon className="w-10 h-10" strokeWidth={1.5} />
                      </div>
                      <h3 className="font-semibold text-base md:text-lg leading-tight text-foreground">
                        {cat.name}
                      </h3>
                    </CardContent>
                  </Card>
                </Link>
              );
            })}
          </div>
        </div>
      </section>

      {/* Offers Section */}
      {offers && offers.length > 0 && (
        <section className="py-24 bg-secondary/30">
          <div className="container mx-auto px-4">
            <div className="flex flex-col md:flex-row justify-between items-center mb-12 gap-4">
              <div className="text-center md:text-start">
                <h2 className="text-3xl md:text-4xl font-bold mb-2">{t('admin.offers')}</h2>
                <div className="h-1 w-20 bg-primary rounded-full md:mx-0 mx-auto"></div>
              </div>
              <Link href="/shop">
                <Button variant="outline">{t('shop.all')}</Button>
              </Link>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8">
              {isLoadingOffers ? (
                Array.from({ length: 4 }).map((_, i) => (
                  <Skeleton key={i} className="w-full aspect-[3/4] rounded-xl" />
                ))
              ) : (
                offers.map((offer) => {
                  return (
                    <Link key={offer.id} href={`/products/${offer.productId}`}>
                      <Card className="h-full flex flex-col hover:shadow-xl hover:border-primary/50 transition-all duration-300 group cursor-pointer overflow-hidden relative border-border/50">
                        <div className="absolute top-4 start-4 z-10 bg-destructive text-destructive-foreground px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider shadow-sm">
                          Sale
                        </div>
                        <CardContent className="p-0 flex-1 flex flex-col">
                          <div className="aspect-square bg-white relative flex items-center justify-center overflow-hidden border-b border-border/30">
                            {offer.imageUrl ? (
                              <img src={offer.imageUrl} alt={lang === 'ar' ? offer.titleAr : offer.titleEn} className="object-contain w-full h-full p-8 group-hover:scale-110 transition-transform duration-500" />
                            ) : (
                              <div className="w-full h-full flex items-center justify-center bg-secondary/50 text-muted-foreground">
                                No Image
                              </div>
                            )}
                          </div>
                          <div className="p-6 flex-1 flex flex-col">
                            <h3 className="font-semibold text-base line-clamp-2 mb-2 flex-1 group-hover:text-primary transition-colors">
                              {lang === 'ar' ? offer.titleAr : offer.titleEn}
                            </h3>
                            <p className="text-sm text-muted-foreground line-clamp-2 mb-4">
                              {lang === 'ar' ? offer.descriptionAr : offer.descriptionEn}
                            </p>
                            <div className="flex items-center gap-3 mt-auto">
                              <div className="font-bold text-xl text-primary">{formatSAR(offer.productPrice)}</div>
                            </div>
                          </div>
                        </CardContent>
                      </Card>
                    </Link>
                  );
                })
              )}
            </div>
          </div>
        </section>
      )}

      {/* Featured Products (Fallback if no offers, or just extra section) */}
      {(!offers || offers.length === 0) && (
        <section className="py-24 bg-secondary/20">
          <div className="container mx-auto px-4">
            <div className="text-center mb-16">
              <h2 className="text-3xl md:text-4xl font-bold mb-4">{t('shop.title')}</h2>
              <div className="h-1 w-20 bg-primary mx-auto rounded-full"></div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8">
              {isLoadingFeatured ? (
                Array.from({ length: 4 }).map((_, i) => (
                  <Skeleton key={i} className="w-full aspect-[3/4] rounded-xl" />
                ))
              ) : (
                featured?.map((product) => {
                  const imageUrl = getPrimaryImageUrl(product);
                  return (
                    <Link key={product.id} href={`/products/${product.id}`}>
                      <Card className="h-full flex flex-col hover:shadow-xl hover:border-primary/50 transition-all duration-300 group cursor-pointer overflow-hidden border-border/50">
                        <CardContent className="p-0 flex-1 flex flex-col">
                          <div className="aspect-square bg-white flex items-center justify-center overflow-hidden border-b border-border/30">
                            {imageUrl ? (
                              <img src={imageUrl} alt={product.name} className="object-contain w-full h-full p-8 group-hover:scale-110 transition-transform duration-500" />
                            ) : (
                              <div className="w-full h-full flex items-center justify-center bg-secondary/50 text-muted-foreground">
                                No Image
                              </div>
                            )}
                          </div>
                          <div className="p-6 flex-1 flex flex-col">
                            <div className="text-xs text-muted-foreground mb-2 font-mono">{product.sku}</div>
                            <h3 className="font-semibold text-base line-clamp-2 mb-4 flex-1 group-hover:text-primary transition-colors">{product.name}</h3>
                            <div className="font-bold text-xl text-primary mt-auto">{formatSAR(product.price)}</div>
                          </div>
                        </CardContent>
                      </Card>
                    </Link>
                  );
                })
              )}
            </div>

            <div className="mt-12 text-center">
              <Link href="/shop">
                <Button size="lg" variant="outline" className="px-8">{t('shop.all')}</Button>
              </Link>
            </div>
          </div>
        </section>
      )}
    </div>
  );
}