import { Link } from "wouter";
import { ShoppingCart, Wrench } from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { useL } from "@/lib/l";
import { FilmPlayer, correctedHeroFilm } from "@/components/store/FilmPlayer";

/**
 * Complete approved 16:9 film, without a crop or text overlay.
 * Desktop: logical-start copy (right in Arabic, left in English), 63% media column.
 * Narrow/tablet: edge-to-edge film first, then compact copy and actions.
 */
export function HeroSection() {
  const { t, lang } = useI18n();
  const L = useL();
  return (
    <section className="fm-dark w-full" aria-label={L("مقدمة", "Introduction")} data-testid="section-hero">
      <div className="mx-auto grid w-full max-w-[80rem] items-center lg:min-h-[400px] lg:grid-cols-[minmax(0,37fr)_minmax(0,63fr)] lg:gap-8 lg:px-6 lg:py-7 xl:gap-10 xl:px-8">
        <div className="min-w-0 lg:order-2" data-testid="hero-media-frame">
          <FilmPlayer sources={correctedHeroFilm} eager videoTestId="video-hero" controlTestId="button-hero-motion"
            label={L("فيلم تعريفي لشركة مستقبل الطب", "Future Med Company introduction film")}
            alt={lang === "ar" ? "أخصائي يستخدم جهاز ليزر في عيادة، ومستلزمات ليزر، وفني صيانة شركة مستقبل الطب" : "Clinician using a laser device, laser supplies, and a Future Med Company service engineer"} />
        </div>

        <div className="flex min-w-0 flex-col gap-3 px-4 py-4 sm:px-6 sm:py-5 lg:order-1 lg:gap-5 lg:p-0" data-testid="hero-copy">
          <div className="min-w-0">
            <p className="hidden items-center gap-2.5 text-[hsl(var(--brand-mint))] lg:flex">
              <span className="h-px w-7 bg-[hsl(var(--brand-mint))]/60" aria-hidden="true" />
              <span className="text-sm font-semibold">{t("hero.title")}</span>
            </p>
            <h1 className="font-display text-[1.45rem] font-bold leading-[1.3] text-white min-[400px]:text-[1.6rem] sm:text-[1.875rem] lg:mt-2 xl:text-[2rem]">
              {L("مستهلكات وصيانة أجهزة الليزر الطبية", "Medical laser consumables and maintenance")}
            </h1>
            <p className="mt-3 hidden max-w-2xl text-[15px] leading-6 text-white/75 sm:block">{t("hero.introduction")}</p>
          </div>
          <div className="fm-hero-actions grid grid-cols-2 gap-2.5">
            <Link href="/shop" data-testid="link-hero-shop" className="fm-btn fm-btn-light min-h-12 min-w-0">
              <ShoppingCart className="h-[18px] w-[18px] shrink-0" />{t("hero.cta.shop")}
            </Link>
            <Link href="/maintenance" data-testid="link-hero-maintenance" className="fm-btn fm-btn-ghost-light min-h-12 min-w-0">
              <Wrench className="h-[18px] w-[18px] shrink-0" />{L("طلب صيانة", "Request maintenance")}
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
