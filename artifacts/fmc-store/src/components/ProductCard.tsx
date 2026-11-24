import { Link } from "wouter";
import { Package } from "lucide-react";
import type { Product } from "@workspace/api-client-react";
import { useI18n } from "@/lib/i18n";
import { useL } from "@/lib/l";
import { formatSAR } from "@/lib/format";
import { getPrimaryImageUrl } from "@/pages/Shop";

export function Price({ amount, className = "" }: { amount: number; className?: string }) {
  return <bdi dir="ltr" className={`tabular-nums ${className}`}>{formatSAR(amount)}</bdi>;
}

export function ProductCard({ product }: { product: Product }) {
  const { lang } = useI18n();
  const L = useL();
  const img = getPrimaryImageUrl(product);
  const name = (lang === "ar" ? product.nameAr : product.nameEn) || product.name;
  return (
    <Link href={`/products/${product.id}`} data-testid={`card-product-${product.id}`} className="group flex h-full flex-col overflow-hidden rounded-2xl border bg-card transition-all hover:border-primary/40 hover:shadow-md">
      <div className="relative aspect-square bg-[hsl(140_20%_97%)]">
        {img ? (
          <img src={img} alt={name} loading="lazy" className="h-full w-full object-contain p-5 transition-transform duration-500 group-hover:scale-[1.04]" />
        ) : (
          <div className="grid h-full place-items-center text-muted-foreground/40"><Package className="h-10 w-10" /></div>
        )}
        {!product.inStock && (
          <span className="absolute top-3 start-3 rounded-full bg-background/90 px-2.5 py-1 text-[11px] font-medium text-muted-foreground border">{L("غير متوفر", "Out of stock")}</span>
        )}
      </div>
      <div className="flex flex-1 flex-col gap-2 p-4">
        <span className="font-mono text-[11px] text-muted-foreground truncate" dir="ltr">{product.sku}</span>
        <h3 className="line-clamp-2 flex-1 text-sm font-semibold leading-snug group-hover:text-primary">{name}</h3>
        <div className="flex items-baseline gap-2">
          <Price amount={product.price} className="font-display text-base font-bold text-primary" />
          {product.compareAtPrice ? <Price amount={product.compareAtPrice} className="text-xs text-muted-foreground line-through" /> : null}
        </div>
      </div>
    </Link>
  );
}
