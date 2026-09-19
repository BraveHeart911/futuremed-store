import React from 'react';
import { Link } from 'wouter';
import { Card, CardContent } from '@/components/ui/card';
import { useI18n } from '@/lib/i18n';
import { getCategoryDisplay } from '@/lib/categories';
import type { Category } from '@workspace/api-client-react';

interface CategorySectionProps {
  categories?: Category[];
}

export function CategorySection({ categories }: CategorySectionProps) {
  const { t, lang } = useI18n();

  return (
    <section className="py-24 bg-background">
      <div className="container mx-auto px-4">
        <div className="text-center mb-16">
          <h2 className="text-3xl md:text-4xl font-bold mb-4">{t('shop.categories')}</h2>
          <div className="h-1 w-20 bg-primary mx-auto rounded-full"></div>
        </div>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 md:gap-6 lg:gap-8">
          {categories?.map((cat) => {
            const catDisplay = getCategoryDisplay(cat.name);
            const displayName = lang === 'ar' ? catDisplay.nameAr : catDisplay.nameEn;
            
            return (
              <Link key={cat.id} href={`/shop?categoryId=${cat.id}`}>
                <Card className="hover:shadow-xl hover:border-primary/40 transition-all duration-500 cursor-pointer group h-full bg-card overflow-hidden border-border/50">
                  <CardContent className="p-0 flex flex-col h-full">
                    {/* Image Area - Clean, photoreal, cohesive */}
                    <div className="aspect-[4/3] w-full relative overflow-hidden bg-zinc-50 flex items-center justify-center">
                      <img 
                        src={catDisplay.imageUrl} 
                        alt={displayName}
                        className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-105"
                        loading="lazy"
                      />
                      {/* Subtle overlay for depth */}
                      <div className="absolute inset-0 bg-gradient-to-t from-black/5 to-transparent pointer-events-none mix-blend-multiply" />
                    </div>
                    
                    {/* Text Area */}
                    <div className="p-4 md:p-5 flex items-center justify-center text-center flex-1 bg-white dark:bg-zinc-950 z-10">
                      <h3 className="font-medium md:font-semibold text-sm md:text-base leading-snug text-foreground group-hover:text-primary transition-colors duration-300">
                        {displayName}
                      </h3>
                    </div>
                  </CardContent>
                </Card>
              </Link>
            );
          })}
        </div>
      </div>
    </section>
  );
}
