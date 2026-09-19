import { Link } from "wouter";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { useListProducts, useListActiveOffers, useListCategories } from "@workspace/api-client-react";
import { formatSAR } from "@/lib/format";
import { useI18n } from "@/lib/i18n";
import { getPrimaryImageUrl } from "@/pages/Shop";
import { getCategoryDisplay } from "@/lib/categories";
import heroImage from "@/assets/hero-cosmetic-laser-v2.jpg";
import { Skeleton } from "@/components/ui/skeleton";

export default function Home() {
  const { t, lang } = useI18n();
  const { data: offers, isLoading: isLoadingOffers } = useListActiveOffers();
  const { data: featured, isLoading: isLoadingFeatured } = useListProducts({ featured: true, limit: 4 });
  const { data: categories } = useListCategories();

  return (
    <div className="flex flex-col min-h-screen">
      {/* Editorial Split Hero Section */}
      <section className="w-full bg-[#f4f7f4] dark:bg-zinc-950 flex flex-col-reverse md:grid md:grid-cols-2 md:h-[80vh] md:min-h-[600px]">
        {/* Text Content */}
        <div className="flex flex-col justify-center px-6 py-10 md:px-12 lg:px-20 z-10 h-full">
          <div className="max-w-xl space-y-6">
            <h1 className="text-4xl md:text-5xl lg:text-6xl font-bold tracking-tight leading-tight text-foreground">
              {t('hero.title')}
            </h1>
            <p className="text-base md:text-xl text-muted-foreground font-light leading-relaxed">
              {t('hero.subtitle')}
            </p>
            <Link href="/shop">
              <Button size="lg" className="w-full sm:w-auto text-base md:text-lg px-8 h-14 bg-primary hover:bg-primary/90 text-primary-foreground border-0 shadow-lg transition-transform hover:scale-105">
                {t('hero.cta.shop')}
              </Button>
            </Link>
          </div>
        </div>

        {/* Image Panel */}
        <div className="relative w-full h-[280px] sm:h-[350px] md:h-full overflow-hidden bg-white dark:bg-zinc-900">
          <img
            src={heroImage}
            alt="Premium Cosmetic Laser Handpiece"
            className="w-full h-full object-cover object-[center_top] md:object-center"
            fetchPriority="high"
            decoding="async"
          />
        </div>
      </section>

      {/* Categories Section */}
      <section className="py-24 bg-background">
        <div className="container mx-auto px-4">
          <div className="text-center mb-16">
            <h2 className="text-3xl md:text-4xl font-bold mb-4">{t('shop.categories')}</h2>
            <div className="h-1 w-20 bg-primary mx-auto rounded-full"></div>
          </div>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 md:gap-6 lg:gap-8">
            {categories?.map((cat) => {
              const catDisplay = getCategoryDisplay(cat.name);
              const Icon = catDisplay.icon;
              return (
                <Link key={cat.id} href={`/shop?categoryId=${cat.id}`}>
                  <Card className="hover:shadow-lg hover:border-primary/50 transition-all duration-300 cursor-pointer group h-full bg-card">
                    <CardContent className="p-4 md:p-6 flex flex-col items-center text-center gap-3 md:gap-4">
                      <div className="p-3 md:p-4 rounded-2xl bg-primary/5 text-primary group-hover:bg-primary group-hover:text-primary-foreground transition-colors duration-300">
                        <Icon className="w-8 h-8 md:w-10 md:h-10" />
                      </div>
                      <h3 className="font-medium md:font-semibold text-sm md:text-base leading-snug text-foreground">
                        {lang === 'ar' ? catDisplay.nameAr : catDisplay.nameEn}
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