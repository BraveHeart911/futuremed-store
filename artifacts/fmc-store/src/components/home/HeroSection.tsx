import { useRef, useState, useEffect } from 'react';
import { Link } from 'wouter';
import { useI18n } from '@/lib/i18n';
import { useL } from '@/lib/l';
import { Play, Pause, ShoppingCart, Wrench } from 'lucide-react';

// Owner-approved final hero film (FMC_Hero_Final.mp4). Master kept byte-identical in media-masters/hero.
// Served from public/media/hero, all with the same 484 frames, sequence and colours as the master:
//  - 1080 mp4: lossless remux of the master (identical H.264 stream, index moved to the front for fast start)
//  - 720 mp4: phone-sized H.264 encode of the master
//  - 1080 webm: VP9 encode for browsers without H.264
//  - poster: exact first frame
const HERO_BASE = `${import.meta.env.BASE_URL}media/hero/`;
const heroVideo1080 = `${HERO_BASE}fmc-hero-final-v1-1080.mp4`;
const heroVideo720 = `${HERO_BASE}fmc-hero-final-v1-720.mp4`;
const heroVideoWebm = `${HERO_BASE}fmc-hero-final-v1-1080.webm`;
const heroImageFallback = `${HERO_BASE}fmc-hero-final-v1-poster.jpg`;

/**
 * Hero: the complete 16:9 film (never cropped) plus a separate copy panel, so text never covers the people or the
 * wall logo. Phones/tablets stack film then copy; desktop puts them side by side in a compact dark-green band.
 * Reduced motion shows the still poster with no controls.
 */
export function HeroSection() {
  const { t, lang } = useI18n();
  const L = useL();
  const videoRef = useRef<HTMLVideoElement>(null);
  const [isPlaying, setIsPlaying] = useState(true);
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(true);
  const [mediaFailed, setMediaFailed] = useState(false);

  useEffect(() => {
    const mediaQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    setPrefersReducedMotion(mediaQuery.matches);
    const handleChange = (e: MediaQueryListEvent) => setPrefersReducedMotion(e.matches);
    mediaQuery.addEventListener('change', handleChange);
    return () => mediaQuery.removeEventListener('change', handleChange);
  }, []);

  useEffect(() => {
    const video = videoRef.current;
    if (!video || prefersReducedMotion || mediaFailed) return;
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            if (isPlaying && !document.hidden) video.play().catch(() => setIsPlaying(false));
          } else {
            video.pause();
          }
        });
      },
      { threshold: 0.1 }
    );
    observer.observe(video);
    const handleVisibilityChange = () => {
      if (document.hidden) {
        video.pause();
      } else if (isPlaying) {
        const rect = video.getBoundingClientRect();
        if (rect.top < window.innerHeight && rect.bottom > 0) video.play().catch(() => setIsPlaying(false));
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      observer.disconnect();
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [isPlaying, prefersReducedMotion, mediaFailed]);

  const togglePlay = () => {
    const video = videoRef.current;
    if (!video) return;
    if (isPlaying) {
      video.pause();
      setIsPlaying(false);
    } else {
      video.play().then(() => setIsPlaying(true)).catch(() => setIsPlaying(false));
    }
  };

  // The full 16:9 frame is always visible (object-contain inside an exact 16:9 box), so the wall logo and the
  // people are never cropped. Copy sits in its own panel: below the film on phones/tablets, beside it from lg.
  const mediaClass = 'absolute inset-0 h-full w-full object-contain';

  return (
    <section className="relative isolate w-full overflow-hidden bg-[hsl(var(--brand-deep))] text-white" aria-label={L('مقدمة', 'Introduction')} data-testid="section-hero">
      <div className="mx-auto grid w-full max-w-7xl lg:grid-cols-[minmax(0,1fr)_minmax(0,0.62fr)] lg:items-center lg:gap-10 lg:px-6 lg:py-8 xl:gap-12">
        <div className="relative aspect-video w-full overflow-hidden bg-black lg:rounded-2xl lg:shadow-[0_20px_50px_-20px_rgba(0,0,0,0.6)] lg:ring-1 lg:ring-white/10" data-testid="hero-media-frame"
          aria-hidden={prefersReducedMotion || mediaFailed ? undefined : true}>
          {prefersReducedMotion || mediaFailed ? (
            <img src={heroImageFallback} alt={lang === 'ar' ? 'أخصائي يستخدم جهاز ليزر في عيادة، ومستلزمات ليزر، وفني صيانة شركة مستقبل الطب' : 'Clinician using a laser device, laser supplies, and a Future Med Company service engineer'} className={mediaClass} fetchPriority="high" decoding="async" width={1920} height={1080} />
          ) : (
            <video
              ref={videoRef}
              poster={heroImageFallback}
              className={mediaClass}
              autoPlay
              loop
              muted
              playsInline
              disablePictureInPicture
              disableRemotePlayback
              preload="auto"
              width={1920}
              height={1080}
              // A <source> skipped for its media query also fires "error"; only fall back once no source is playable.
              onError={(e) => { const v = e.currentTarget; if (v.error || v.networkState === HTMLMediaElement.NETWORK_NO_SOURCE) setMediaFailed(true); }}
              aria-label={lang === 'ar' ? 'فيلم تعريفي لشركة مستقبل الطب' : 'Future Med Company introduction film'}
              data-testid="video-hero"
            >
              <source src={heroVideo720} media="(max-width: 767px)" type='video/mp4; codecs="avc1.4D401F"' />
              <source src={heroVideo1080} type='video/mp4; codecs="avc1.4D4028"' />
              <source src={heroVideoWebm} type='video/webm; codecs="vp9"' />
            </video>
          )}
          {!prefersReducedMotion && !mediaFailed && (
            <button
              onClick={togglePlay}
              className="absolute bottom-3 end-3 z-20 grid h-10 w-10 place-items-center rounded-full border border-white/25 bg-black/45 text-white backdrop-blur-md transition-colors hover:bg-black/65 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
              aria-label={isPlaying ? (lang === 'ar' ? 'إيقاف الحركة مؤقتاً' : 'Pause motion') : (lang === 'ar' ? 'تشغيل الحركة' : 'Play motion')}
              aria-pressed={!isPlaying}
              data-testid="button-hero-motion"
            >
              {isPlaying ? <Pause className="h-4 w-4 fill-current" /> : <Play className="h-4 w-4 fill-current" />}
            </button>
          )}
        </div>

        <div className="px-5 py-6 sm:px-6 md:py-7 lg:px-0 lg:py-0" data-testid="hero-copy">
          <p className="text-[13px] font-semibold text-[hsl(var(--brand-mint))] md:text-sm">{t('hero.title')}</p>
          <h1 className="mt-1.5 font-display text-[1.6rem] font-bold leading-[1.25] tracking-tight sm:text-3xl lg:text-[2.1rem] xl:text-[2.4rem]">
            {L('مستهلكات وصيانة أجهزة الليزر الطبية', 'Medical laser consumables and maintenance')}
          </h1>
          <p className="mt-2.5 max-w-xl text-[14.5px] leading-7 text-white/75 md:text-base">{t('hero.introduction')}</p>
          <div className="mt-5 grid grid-cols-2 gap-2.5 sm:flex sm:flex-wrap">
            <Link href="/shop" data-testid="link-hero-shop"
              className="inline-flex h-11 min-w-0 items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-white px-3 text-[14px] min-[360px]:px-5 min-[360px]:text-[15px] font-semibold text-primary shadow-sm transition-colors hover:bg-white/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-[hsl(var(--brand-deep))] sm:px-6">
              <ShoppingCart className="h-[18px] w-[18px] shrink-0" />{t('hero.cta.shop')}
            </Link>
            <Link href="/maintenance" data-testid="link-hero-maintenance"
              className="inline-flex h-11 min-w-0 items-center justify-center gap-2 whitespace-nowrap rounded-xl border border-white/35 px-3 text-[14px] min-[360px]:px-5 min-[360px]:text-[15px] font-semibold text-white transition-colors hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white sm:px-6">
              <Wrench className="h-[18px] w-[18px] shrink-0" />{L('طلب صيانة', 'Request service')}
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
