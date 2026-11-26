import { Link } from "wouter";
import { ShoppingCart, Wrench } from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { useL } from "@/lib/l";
import { FilmPlayer, film } from "@/components/store/FilmPlayer";

/**
 * Cinematic hero. The approved film is the dominant element: the complete 16:9 frame, never cropped and never covered
 * by text, sized to the viewport height on desktop so the title bar and the service rail stay above the fold.
 * Behind it, an ambient wash made from the film's own first frame (blurred) extends the picture into the band.
 * Phones: edge-to-edge film, then a compact title + the two primary actions.
 */
export function HeroSection() {
  const { t, lang } = useI18n();
  const L = useL();
  return (
    <section className="fm-dark relative isolate w-full overflow-hidden" aria-label={L("مقدمة", "Introduction")} data-testid="section-hero">
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10 hidden scale-110 bg-cover bg-center opacity-35 blur-3xl md:block" style={{ backgroundImage: `url(${film.poster})` }} />
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10 hidden bg-[hsl(var(--brand-deep)/0.55)] md:block" />

      <div className="relative mx-auto w-full md:px-6 md:pt-6 lg:pt-7" style={{ width: "min(100%, max(44rem, calc((100svh - 18.75rem) * 16 / 9)), 84rem)" }}>
        <div className="fm-corners-md md:rounded-[6px] md:shadow-[0_40px_100px_-30px_rgba(0,0,0,0.9)] md:ring-1 md:ring-white/10" style={{ ["--corner" as string]: "hsl(95 30% 80% / .75)" }} data-testid="hero-media-frame">
          <FilmPlayer eager className="md:rounded-[6px]" videoTestId="video-hero" controlTestId="button-hero-motion"
            label={L("فيلم تعريفي لشركة مستقبل الطب", "Future Med Company introduction film")}
            alt={lang === "ar" ? "أخصائي يستخدم جهاز ليزر في عيادة، ومستلزمات ليزر، وفني صيانة شركة مستقبل الطب" : "Clinician using a laser device, laser supplies, and a Future Med Company service engineer"} />
        </div>

        <div className="flex flex-col gap-4 px-4 pb-5 pt-4 sm:px-6 md:flex-row md:items-end md:justify-between md:gap-10 md:px-0 md:pb-7 md:pt-6" data-testid="hero-copy">
          <div className="min-w-0">
            <p className="hidden items-center gap-2.5 text-[hsl(var(--brand-mint))] md:flex">
              <span className="h-px w-7 bg-[hsl(var(--brand-mint))]/60" aria-hidden="true" />
              <span className="text-sm font-semibold">{t("hero.title")}</span>
            </p>
            <h1 className="font-display text-[1.45rem] font-bold leading-[1.3] text-white min-[400px]:text-[1.6rem] md:mt-2 md:text-[2.1rem] lg:text-[2.5rem]">
              {L("مستهلكات وصيانة أجهزة الليزر الطبية", "Medical laser consumables and maintenance")}
            </h1>
            <p className="mt-2 hidden max-w-2xl text-[15px] leading-7 text-white/65 lg:block">{t("hero.introduction")}</p>
          </div>
          <div className="grid shrink-0 grid-cols-2 gap-2.5 md:flex md:gap-3">
            <Link href="/shop" data-testid="link-hero-shop" className="fm-btn fm-btn-light h-12 min-w-0 px-3 text-[15px] min-[360px]:px-5 md:px-7">
              <ShoppingCart className="h-[18px] w-[18px] shrink-0" />{t("hero.cta.shop")}
            </Link>
            <Link href="/maintenance" data-testid="link-hero-maintenance" className="fm-btn fm-btn-ghost-light h-12 min-w-0 px-3 text-[15px] min-[360px]:px-5 md:px-7">
              <Wrench className="h-[18px] w-[18px] shrink-0" />{L("طلب صيانة", "Request maintenance")}
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
