import { Link } from "wouter";
import { Aperture, ArrowUpLeft, ArrowUpRight, Droplets, Glasses, Ruler } from "lucide-react";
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
/**
 * Optical zoom per artwork so each product fills its tile (measured from the white margins of each file; the files
 * themselves are unchanged). The sapphire-windows artwork is a full photograph, so it fills its tile instead.
 */
const ZOOM: Record<string, number> = { "laser-safety-eyewear": 1.08, "cryogen-cooling": 0.96, "distance-gauges": 1.0, "handpiece-accessories": 0.98, "window-holder": 1.0 };
const PHOTO_FILL = new Set(["laser-optical"]);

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

export function CategoryTile({ tile, linkless = false }: { tile: StoreTile; index?: number; linkless?: boolean }) {
  const { lang, dir } = useI18n();
  const L = useL();
  const Arrow = dir === "rtl" ? ArrowUpLeft : ArrowUpRight;
  const name = lang === "ar" ? tile.nameAr : tile.nameEn;
  const other = lang === "ar" ? tile.nameEn : tile.nameAr;
  const Icon = ICONS[tile.slug];
  const fill = PHOTO_FILL.has(tile.key);
  const body = (
    <>
      <span className={`relative block aspect-[4/3] w-full overflow-hidden ${fill ? "bg-[hsl(var(--brand-deep))]" : "fm-tile-plate"}`}>
        {tile.image ? (
          <img src={tile.image} alt="" width={800} height={600} loading="lazy" style={{ ["--z" as string]: ZOOM[tile.key] ?? 1 }}
            className={`h-full w-full scale-[var(--z)] transition-[scale] duration-700 ease-out group-hover:scale-[calc(var(--z)*1.06)] ${fill ? "object-cover" : "object-contain mix-blend-multiply"}`} />
        ) : Icon ? (
          <span className="grid h-full w-full place-items-center bg-secondary" data-testid={`fallback-category-${tile.key}`}>
            <Icon className="h-10 w-10 text-primary/80" />
          </span>
        ) : null}
        {typeof tile.productCount === "number" && tile.productCount > 0 && (
          <span className="absolute top-2 start-2 rounded-full bg-white/90 px-2 py-0.5 text-[10.5px] font-semibold text-primary shadow-sm ring-1 ring-border/70 backdrop-blur md:top-3 md:start-3 md:text-[11px]">
            <span className="fm-num">{tile.productCount}</span> {L("منتج", tile.productCount === 1 ? "product" : "products")}
          </span>
        )}
      </span>
      <span className="flex flex-1 items-center gap-2 border-t border-border/70 px-3 py-2.5 md:gap-3 md:px-4 md:py-3.5">
        <span className="min-w-0 flex-1 text-start">
          <span className="line-clamp-2 block text-[12.5px] font-semibold leading-snug min-[380px]:text-[13.5px] md:text-[15px]">{name}</span>
          <span className="mt-0.5 line-clamp-1 hidden text-[11.5px] text-muted-foreground sm:block"><bdi>{other}</bdi></span>
        </span>
        {!linkless && (
          <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full border border-border text-primary transition-colors group-hover:border-primary group-hover:bg-primary group-hover:text-primary-foreground md:h-9 md:w-9">
            <Arrow className="h-4 w-4" />
          </span>
        )}
      </span>
    </>
  );
  const cls = "group flex h-full flex-col overflow-hidden rounded-2xl border border-border/80 bg-white transition-all duration-300";
  const testId = tile.id != null ? `card-category-${tile.id}` : `card-category-${tile.key}`;
  if (linkless) return <div className={cls} data-testid={testId}>{body}</div>;
  return (
    <Link href={tile.href} data-testid={testId} className={`${cls} hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-[var(--shadow-lg)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring`}>
      {body}
    </Link>
  );
}

export function CategoryGrid({ categories, isLoading, linkless }: { categories?: (Pick<Category, "id" | "name" | "slug"> & { productCount?: number })[]; isLoading?: boolean; linkless?: boolean }) {
  const grid = "grid grid-cols-2 gap-2.5 sm:gap-4 md:grid-cols-3 lg:gap-5";
  if (isLoading) {
    return <div className={grid}>{Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="aspect-[4/4] rounded-2xl" />)}</div>;
  }
  return (
    <div className={grid}>
      {storeTiles(categories).map((t) => <CategoryTile key={t.key} tile={t} linkless={linkless} />)}
    </div>
  );
}

/** Compact heading kept for existing callers (offers, admin preview). */
export function SectionHeading({ title, action }: { title: string; action?: React.ReactNode }) {
  return (
    <div className="mb-4 flex items-end justify-between gap-4 md:mb-6">
      <h2 className="font-display text-xl font-bold md:text-[1.75rem]">{title}</h2>
      {action}
    </div>
  );
}

export function CategorySection({ categories, isLoading, linkless }: { categories?: (Pick<Category, "id" | "name" | "slug"> & { productCount?: number })[]; isLoading?: boolean; linkless?: boolean }) {
  const L = useL();
  if (!isLoading && (!categories || categories.length === 0)) return null;
  return (
    <section className="pb-12 pt-8 md:pb-20 md:pt-14" aria-labelledby="home-categories">
      <div className="fm-container">
        <div className="mb-5 flex items-end justify-between gap-4 md:mb-8">
          <div className="min-w-0">
            <p className="fm-kicker">{L("الفئات", "Categories")}</p>
            <h2 id="home-categories" className="mt-2 font-display text-[1.5rem] font-bold leading-tight md:text-[2.1rem]">{L("تسوّق حسب الفئة", "Shop by category")}</h2>
          </div>
          {!linkless && <Link href="/shop" className="fm-link inline-flex shrink-0 items-center gap-1 text-sm" data-testid="link-all-categories">{L("كل المنتجات", "All products")}</Link>}
        </div>
        <CategoryGrid categories={categories} isLoading={isLoading} linkless={linkless} />
      </div>
    </section>
  );
}
