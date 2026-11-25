import { Link } from "wouter";
import { Tag, Package, CalendarClock } from "lucide-react";
import { useListActiveOffers, type Offer } from "@workspace/api-client-react";
import { Skeleton } from "@/components/ui/skeleton";
import { PageHeader, ErrorState } from "@/components/PageHeader";
import { Price } from "@/components/ProductCard";
import { useI18n } from "@/lib/i18n";
import { useL } from "@/lib/l";

export function OfferCard({ offer }: { offer: Offer }) {
  const { lang } = useI18n();
  const L = useL();
  const title = lang === "ar" ? offer.titleAr : offer.titleEn;
  const ends = offer.endsAt ? new Date(offer.endsAt) : null;
  return (
    <Link href={`/products/${offer.productId}`} data-testid={`card-offer-${offer.id}`} className="group flex h-full flex-col overflow-hidden rounded-2xl border bg-card hover:border-primary/40 hover:shadow-md transition-all">
      <div className="relative aspect-[4/3] bg-[hsl(100_16%_96.5%)]">
        {offer.imageUrl ? (
          <img src={offer.imageUrl} alt={title} loading="lazy" className="h-full w-full object-contain p-6 transition-transform duration-500 group-hover:scale-[1.04]" />
        ) : (
          <div className="grid h-full place-items-center text-muted-foreground/40"><Package className="h-10 w-10" /></div>
        )}
        <span className="absolute top-3 start-3 inline-flex items-center gap-1 rounded-full bg-primary px-2.5 py-1 text-[11px] font-semibold text-primary-foreground"><Tag className="h-3 w-3" />{L("عرض", "Offer")}</span>
      </div>
      <div className="flex flex-1 flex-col gap-2 p-5">
        <h3 className="font-display font-semibold leading-snug group-hover:text-primary">{title}</h3>
        <p className="line-clamp-2 text-sm text-muted-foreground">{lang === "ar" ? offer.descriptionAr : offer.descriptionEn}</p>
        <div className="mt-auto flex items-center justify-between pt-2">
          <Price amount={offer.productPrice} className="font-display font-bold text-primary" />
          {ends && !isNaN(ends.getTime()) && (
            <span className="inline-flex items-center gap-1 text-xs text-muted-foreground"><CalendarClock className="h-3.5 w-3.5" />{L("حتى", "Until")} {ends.toLocaleDateString(lang === "ar" ? "ar-SA" : "en-GB")}</span>
          )}
        </div>
      </div>
    </Link>
  );
}

export default function Offers() {
  const L = useL();
  const { data, isLoading, isError, refetch } = useListActiveOffers();
  return (
    <div>
      <PageHeader eyebrow="OFFERS" title={L("العروض الحالية", "Current offers")} lead={L("عروض فعّالة على منتجات الكتالوج. الأسعار المعروضة هي أسعار المنتجات الحالية.", "Active offers on catalogue items. Prices shown are current product prices.")} />
      <div className="mx-auto max-w-7xl px-4 sm:px-6 py-10">
        {isError ? (
          <ErrorState message={L("تعذر تحميل العروض.", "Could not load offers.")} onRetry={() => refetch()} retryLabel={L("إعادة المحاولة", "Retry")} />
        ) : isLoading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">{Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-72 rounded-2xl" />)}</div>
        ) : !data || data.length === 0 ? (
          <div className="rounded-3xl border border-dashed p-10 text-center" data-testid="status-offers-empty">
            <Tag className="mx-auto h-8 w-8 text-primary/50 mb-3" />
            <h2 className="font-display text-xl font-semibold">{L("لا توجد عروض فعّالة الآن", "No active offers right now")}</h2>
            <p className="mt-2 text-sm text-muted-foreground">{L("تصفح الكتالوج الكامل أو اطلب تسعيرة لكميات العيادات.", "Browse the full catalogue or request a quote for clinic quantities.")}</p>
            <div className="mt-5 flex justify-center gap-2">
              <Link href="/shop" className="rounded-full bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground">{L("المتجر", "Shop")}</Link>
              <Link href="/quote" className="rounded-full border px-5 py-2.5 text-sm font-medium">{L("طلب تسعيرة", "Request a quote")}</Link>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">{data.map((o) => <OfferCard key={o.id} offer={o} />)}</div>
        )}
      </div>
    </div>
  );
}
