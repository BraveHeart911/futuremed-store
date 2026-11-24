import { Link } from "wouter";
import { ArrowUpLeft, ArrowUpRight } from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { useL } from "@/lib/l";
import { getCategoryDisplay } from "@/lib/categories";
import { Skeleton } from "@/components/ui/skeleton";
import type { Category } from "@workspace/api-client-react";

export function CategoryTile({ cat, index }: { cat: Category; index: number }) {
  const { lang, dir } = useI18n();
  const L = useL();
  const d = getCategoryDisplay(cat.name);
  const Arrow = dir === "rtl" ? ArrowUpLeft : ArrowUpRight;
  return (
    <Link
      href={`/shop?categoryId=${cat.id}`}
      data-testid={`card-category-${cat.id}`}
      className="group relative flex min-h-[132px] flex-col justify-between overflow-hidden rounded-2xl border bg-card p-4 sm:p-5 transition-all hover:border-primary/40 hover:shadow-md fm-rise"
      style={{ animationDelay: `${index * 40}ms` }}
    >
      <div className="flex items-start justify-between gap-2">
        <span className="font-mono text-xs text-muted-foreground" dir="ltr">{String(index + 1).padStart(2, "0")}</span>
        <Arrow className="h-4 w-4 text-primary opacity-40 transition-all group-hover:opacity-100" />
      </div>
      <div>
        <h3 className="font-display text-base sm:text-lg font-semibold leading-snug group-hover:text-primary">{lang === "ar" ? d.nameAr : d.nameEn}</h3>
        {typeof cat.productCount === "number" && (
          <p className="mt-1 text-xs text-muted-foreground">{cat.productCount} {L("منتج", cat.productCount === 1 ? "product" : "products")}</p>
        )}
      </div>
      <span className="absolute inset-x-0 bottom-0 h-0.5 origin-left scale-x-0 bg-primary transition-transform group-hover:scale-x-100" />
    </Link>
  );
}

export function CategoryGrid({ categories, isLoading }: { categories?: Category[]; isLoading?: boolean }) {
  if (isLoading) {
    return (
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        {Array.from({ length: 8 }).map((_, i) => <Skeleton key={i} className="h-[132px] rounded-2xl" />)}
      </div>
    );
  }
  return (
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
      {categories?.map((c, i) => <CategoryTile key={c.id} cat={c} index={i} />)}
    </div>
  );
}

export function CategorySection({ categories, isLoading }: { categories?: Category[]; isLoading?: boolean }) {
  const L = useL();
  if (!isLoading && (!categories || categories.length === 0)) return null;
  return (
    <section className="py-14 md:py-20">
      <div className="mx-auto max-w-7xl px-4 sm:px-6">
        <div className="mb-8 flex items-end justify-between gap-4">
          <div>
            <div className="fm-rule mb-3" />
            <h2 className="font-display text-2xl md:text-4xl font-bold">{L("تصفح الفئات", "Browse categories")}</h2>
          </div>
          <Link href="/categories" className="text-sm font-medium text-primary hover:underline" data-testid="link-all-categories">{L("عرض الكل", "View all")}</Link>
        </div>
        <CategoryGrid categories={categories} isLoading={isLoading} />
      </div>
    </section>
  );
}
