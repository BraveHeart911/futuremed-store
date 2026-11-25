import { Link } from "wouter";
import { Aperture, Droplets, Glasses, Ruler } from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { useL } from "@/lib/l";
import { getCategoryDisplay } from "@/lib/categories";
import { IconGasProducts, IconHandpiece } from "@/components/category-icons";
import { Skeleton } from "@/components/ui/skeleton";
import type { Category } from "@workspace/api-client-react";

/** Fallback icons, used only if a category has no owner-photo artwork. */
const ICONS: Record<string, (p: { className?: string }) => React.ReactNode> = {
  "laser-safety-eyewear": (p) => <Glasses strokeWidth={1.5} {...p} />,
  "cryogen-cooling": (p) => <IconGasProducts {...p} />,
  "distance-gauges": (p) => <Ruler strokeWidth={1.5} {...p} />,
  "handpiece-accessories": (p) => <IconHandpiece {...p} />,
  "laser-optical": (p) => <Aperture strokeWidth={1.5} {...p} />,
  "water-filtration-di": (p) => <Droplets strokeWidth={1.5} {...p} />,
  "window-holder": (p) => <Aperture strokeWidth={1.5} {...p} />,
};

/**
 * Public category artwork: standalone files in public/category-art, cut from the owner's own product photos
 * (no AI or internet images, and never a Draft-media endpoint). See public/category-art/README.md for sources.
 */
const ART_BASE = `${import.meta.env.BASE_URL}category-art/`;
const ART: Record<string, string> = {
  "laser-safety-eyewear": `${ART_BASE}laser-safety-eyewear.webp`,
  "cryogen-cooling": `${ART_BASE}cryogen-cooling.webp`,
  "distance-gauges": `${ART_BASE}distance-gauges.webp`,
  "handpiece-accessories": `${ART_BASE}handpiece-accessories.webp`,
  "laser-optical": `${ART_BASE}laser-optical.webp`,
  "window-holder": `${ART_BASE}window-holder.webp`,
};

export type StoreTile = { key: string; id: number | null; nameAr: string; nameEn: string; href: string; image: string | null; slug: string; productCount?: number };

/**
 * The six storefront tiles. The six catalogue categories stay unchanged; only the water-filtration tile is shown as
 * "Window Holder", linking to a name search for that part (it is catalogued under Handpiece Accessories).
 */
export function storeTiles(categories: (Pick<Category, "id" | "name" | "slug"> & { productCount?: number })[] | undefined): StoreTile[] {
  return (categories ?? []).map((c) => {
    if (c.slug === "water-filtration-di") {
      return { key: "window-holder", id: null, slug: "window-holder", nameAr: "حامل النافذة", nameEn: "Window Holder", href: "/shop?search=Window%20Holder", image: ART["window-holder"] };
    }
    const d = getCategoryDisplay(c.name);
    return { key: c.slug, id: c.id, slug: c.slug, nameAr: d.nameAr, nameEn: d.nameEn, href: `/shop?categoryId=${c.id}`, image: ART[c.slug] ?? null, productCount: c.productCount };
  });
}

export function CategoryTile({ tile, linkless = false }: { tile: StoreTile; linkless?: boolean }) {
  const { lang } = useI18n();
  const L = useL();
  const name = lang === "ar" ? tile.nameAr : tile.nameEn;
  const Icon = ICONS[tile.slug];
  const body = (
    <>
      <span className="relative block aspect-[4/3] w-full overflow-hidden rounded-xl bg-white">
        {tile.image ? (
          <img src={tile.image} alt="" width={800} height={600}
            className="h-full w-full object-contain transition-transform duration-500 group-hover:scale-[1.04]" />
        ) : Icon ? (
          <span className="grid h-full w-full place-items-center bg-[hsl(100_18%_95%)]" data-testid={`fallback-category-${tile.key}`}>
            <Icon className="h-10 w-10 text-primary/80" />
          </span>
        ) : null}
      </span>
      <span className="mt-2 block px-1 text-center">
        <span className="line-clamp-2 text-[13px] font-semibold leading-snug sm:text-sm">{name}</span>
        {typeof tile.productCount === "number" && tile.productCount > 0 && (
          <span className="mt-0.5 block text-[11px] text-muted-foreground">{tile.productCount} {L("منتج", tile.productCount === 1 ? "product" : "products")}</span>
        )}
      </span>
    </>
  );
  const cls = "group flex h-full flex-col rounded-2xl border border-border/80 bg-white p-1.5 pb-2.5 transition-all";
  const testId = tile.id != null ? `card-category-${tile.id}` : `card-category-${tile.key}`;
  if (linkless) return <div className={cls} data-testid={testId}>{body}</div>;
  return (
    <Link href={tile.href} data-testid={testId} className={`${cls} hover:border-primary/40 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring`}>
      {body}
    </Link>
  );
}

export function CategoryGrid({ categories, isLoading, linkless }: { categories?: (Pick<Category, "id" | "name" | "slug"> & { productCount?: number })[]; isLoading?: boolean; linkless?: boolean }) {
  const grid = "grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6 sm:gap-3";
  if (isLoading) {
    return <div className={grid}>{Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="aspect-[4/4] rounded-2xl" />)}</div>;
  }
  return (
    <div className={grid}>
      {storeTiles(categories).map((t) => <CategoryTile key={t.key} tile={t} linkless={linkless} />)}
    </div>
  );
}

export function SectionHeading({ title, action }: { title: string; action?: React.ReactNode }) {
  return (
    <div className="mb-3.5 flex items-center justify-between gap-4 md:mb-5">
      <h2 className="flex items-center gap-2 font-display text-lg font-bold md:text-2xl">
        <span className="h-5 w-1 rounded-full bg-primary md:h-6" aria-hidden="true" />{title}
      </h2>
      {action}
    </div>
  );
}

export function CategorySection({ categories, isLoading, linkless }: { categories?: (Pick<Category, "id" | "name" | "slug"> & { productCount?: number })[]; isLoading?: boolean; linkless?: boolean }) {
  const L = useL();
  if (!isLoading && (!categories || categories.length === 0)) return null;
  return (
    <section className="py-6 md:py-9" aria-labelledby="home-categories">
      <div className="mx-auto max-w-7xl px-4 sm:px-6">
        <div id="home-categories">
          <SectionHeading title={L("الفئات", "Categories")}
            action={linkless ? null : <Link href="/shop" className="text-sm font-medium text-primary hover:underline" data-testid="link-all-categories">{L("كل المنتجات", "All products")}</Link>} />
        </div>
        <CategoryGrid categories={categories} isLoading={isLoading} linkless={linkless} />
      </div>
    </section>
  );
}
