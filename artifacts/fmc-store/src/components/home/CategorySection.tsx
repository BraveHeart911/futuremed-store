import { Link } from "wouter";
import { Aperture, Droplets, Glasses, Ruler } from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { useL } from "@/lib/l";
import { getCategoryDisplay } from "@/lib/categories";
import { IconGasProducts, IconHandpiece } from "@/components/category-icons";
import { Skeleton } from "@/components/ui/skeleton";
import type { Category } from "@workspace/api-client-react";

/**
 * Neutral line icons for the six approved categories. Public tiles use these until the owner authorises
 * category artwork; product photos of Draft items are never used on public pages.
 */
const ICONS: Record<string, (p: { className?: string }) => React.ReactNode> = {
  "laser-safety-eyewear": (p) => <Glasses strokeWidth={1.5} {...p} />,
  "cryogen-cooling": (p) => <IconGasProducts {...p} />,
  "distance-gauges": (p) => <Ruler strokeWidth={1.5} {...p} />,
  "handpiece-accessories": (p) => <IconHandpiece {...p} />,
  "laser-optical": (p) => <Aperture strokeWidth={1.5} {...p} />,
  "water-filtration-di": (p) => <Droplets strokeWidth={1.5} {...p} />,
};

export type CategoryTileProps = {
  cat: Pick<Category, "id" | "name" | "slug"> & { productCount?: number };
  /** Admin preview only: a photo from the Draft catalogue, rendered behind authentication. */
  imageUrl?: string | null;
  /** Admin preview renders tiles without navigation. */
  href?: string | null;
  compact?: boolean;
};

export function CategoryTile({ cat, imageUrl, href = `/shop?categoryId=${cat.id}`, compact = false }: CategoryTileProps) {
  const { lang } = useI18n();
  const L = useL();
  const d = getCategoryDisplay(cat.name);
  const name = lang === "ar" ? d.nameAr : d.nameEn;
  const Icon = ICONS[cat.slug];
  const body = (
    <>
      <span className={`relative grid w-full place-items-center overflow-hidden rounded-xl bg-[hsl(140_22%_96%)] ${compact ? "aspect-[4/3]" : "aspect-[4/3] sm:aspect-[16/10]"}`}>
        {imageUrl ? (
          <img src={imageUrl} alt="" loading="lazy" className="h-full w-full object-contain p-3 mix-blend-multiply transition-transform duration-500 group-hover:scale-[1.05]" />
        ) : Icon ? (
          <Icon className="h-10 w-10 text-primary/80 transition-transform duration-300 group-hover:scale-110 sm:h-12 sm:w-12" />
        ) : null}
      </span>
      <span className="mt-2.5 block px-1 text-center">
        <span className="line-clamp-2 text-[13px] font-semibold leading-snug sm:text-sm">{name}</span>
        {typeof cat.productCount === "number" && cat.productCount > 0 && (
          <span className="mt-0.5 block text-[11px] text-muted-foreground">{cat.productCount} {L("منتج", cat.productCount === 1 ? "product" : "products")}</span>
        )}
      </span>
    </>
  );
  const cls = "group flex h-full flex-col rounded-2xl border border-border/80 bg-white p-2 pb-3 shadow-[0_1px_2px_hsl(153_40%_15%/0.05)] transition-all";
  if (!href) return <div className={cls} data-testid={`card-category-${cat.id}`}>{body}</div>;
  return (
    <Link href={href} data-testid={`card-category-${cat.id}`} className={`${cls} hover:border-primary/40 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring`}>
      {body}
    </Link>
  );
}

export function CategoryGrid({ categories, isLoading, images, linkless }: { categories?: CategoryTileProps["cat"][]; isLoading?: boolean; images?: Record<number, string | null>; linkless?: boolean }) {
  const grid = "grid grid-cols-2 gap-3 min-[400px]:grid-cols-3 lg:grid-cols-6 sm:gap-4";
  if (isLoading) {
    return <div className={grid}>{Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="aspect-[4/5] rounded-2xl" />)}</div>;
  }
  return (
    <div className={grid}>
      {categories?.map((c) => <CategoryTile key={c.id} cat={c} imageUrl={images?.[c.id]} href={linkless ? null : undefined} />)}
    </div>
  );
}

export function SectionHeading({ title, action }: { title: string; action?: React.ReactNode }) {
  return (
    <div className="mb-5 flex items-center justify-between gap-4 md:mb-7">
      <h2 className="flex items-center gap-2.5 font-display text-xl font-bold md:text-3xl">
        <span className="h-6 w-1 rounded-full bg-primary md:h-8" aria-hidden="true" />{title}
      </h2>
      {action}
    </div>
  );
}

export function CategorySection({ categories, isLoading, images, linkless }: { categories?: CategoryTileProps["cat"][]; isLoading?: boolean; images?: Record<number, string | null>; linkless?: boolean }) {
  const L = useL();
  if (!isLoading && (!categories || categories.length === 0)) return null;
  return (
    <section className="py-10 md:py-16" aria-labelledby="home-categories">
      <div className="mx-auto max-w-7xl px-4 sm:px-6">
        <div id="home-categories">
          <SectionHeading title={L("تصفح الفئات", "Browse categories")}
            action={linkless ? null : <Link href="/categories" className="text-sm font-medium text-primary hover:underline" data-testid="link-all-categories">{L("عرض الكل", "View all")}</Link>} />
        </div>
        <CategoryGrid categories={categories} isLoading={isLoading} images={images} linkless={linkless} />
      </div>
    </section>
  );
}
