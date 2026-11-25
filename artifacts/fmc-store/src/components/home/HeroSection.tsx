import { useRef, useState, useEffect } from 'react';
import { Link } from 'wouter';
import { useI18n } from '@/lib/i18n';
import { useL } from '@/lib/l';
import { Play, Pause, ShoppingCart, Wrench } from 'lucide-react';

// The approved cinematic asset, used unchanged (no re-encode, no edits). Only CSS cropping/overlay differs.
import heroVideo from '@/assets/hero-motion-compatible.mp4';
import heroVideoWebm from '@/assets/hero-motion.webm';
import heroImageFallback from '@/assets/hero-fallback.jpg';

/**
 * Full-width cinematic hero. Phones: the video fills the upper part (cropped toward the nozzle and mist),
 * fading into a dark panel that carries the copy. Tablet/desktop: the video fills the whole band with a
 * directional dark overlay behind the copy. Reduced motion shows the still poster with no controls.
 */
export function HeroSection() {
  const { t, lang, dir } = useI18n();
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

  const isRtl = dir === 'rtl';
  const mediaClass = 'absolute inset-0 h-full w-full object-cover object-[6%_50%] md:object-[18%_50%]';

  return (
    <section className="relative isolate w-full overflow-hidden bg-[#0b1a14] text-white" aria-label={L('مقدمة', 'Introduction')} data-testid="section-hero">
      <div className="relative flex flex-col md:h-[min(68vh,560px)] md:min-h-[460px] md:justify-center">
        {/* Media: a 240-300px band on phones (shows nozzle, mist and body), full background from md */}
        <div className="relative h-[210px] w-full min-[430px]:h-[240px] sm:h-[300px] md:absolute md:inset-0 md:h-full" aria-hidden={prefersReducedMotion || mediaFailed ? undefined : true}>
          {prefersReducedMotion || mediaFailed ? (
            <img src={heroImageFallback} alt={lang === 'ar' ? 'قبضة ليزر تجميلي' : 'Cosmetic laser handpiece'} className={mediaClass} fetchPriority="high" decoding="async" />
          ) : (
            <video
              ref={videoRef}
              poster={heroImageFallback}
              className={mediaClass}
              loop
              muted
              playsInline
              preload="metadata"
              onError={() => setMediaFailed(true)}
              aria-label={lang === 'ar' ? 'لقطة سينمائية لقبضة ليزر مع رذاذ تبريد' : 'Cinematic shot of laser handpiece with cooling mist'}
            >
              <source src={heroVideo} type='video/mp4; codecs="avc1.42C01F"' />
              <source src={heroVideoWebm} type='video/webm; codecs="vp9"' />
            </video>
          )}
          {/* Phone: fade the media into the dark copy panel */}
          <div className="absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-[#0b1a14] to-transparent md:hidden" />
        </div>
        {/* Tablet/desktop: directional overlay behind the copy, plus a soft floor for the controls */}
        <div className={`pointer-events-none absolute inset-0 hidden md:block ${isRtl ? 'bg-gradient-to-l' : 'bg-gradient-to-r'} from-[#0b1a14]/90 via-[#0b1a14]/55 to-transparent`} />
        <div className="pointer-events-none absolute inset-x-0 bottom-0 hidden h-32 bg-gradient-to-t from-[#0b1a14]/60 to-transparent md:block" />

        <div className="relative z-10 mx-auto -mt-6 w-full max-w-7xl px-5 pb-8 sm:px-6 md:mt-0 md:py-16">
          <div className="max-w-[34rem] lg:max-w-xl">
            <h1 className="font-display text-[2rem] font-bold leading-[1.2] tracking-tight sm:text-4xl md:text-5xl lg:text-[3.4rem]">
              {t('hero.title')}
            </h1>
            <p className="mt-3 text-lg font-medium leading-relaxed text-white/95 md:mt-4 md:text-2xl">{t('hero.subtitle')}</p>
            <p className="mt-3 text-[15px] leading-7 text-white/75 md:text-lg md:leading-8">{t('hero.introduction')}</p>
            <div className="mt-7 grid grid-cols-2 gap-3 sm:flex sm:flex-wrap">
              <Link href="/shop" data-testid="link-hero-shop"
                className="inline-flex h-12 min-w-0 items-center justify-center gap-2 rounded-xl bg-primary px-5 text-[15px] font-semibold text-primary-foreground shadow-lg shadow-black/20 transition-colors hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-[#0b1a14] sm:px-7">
                <ShoppingCart className="h-[18px] w-[18px] shrink-0" />{t('hero.cta.shop')}
              </Link>
              <Link href="/maintenance" data-testid="link-hero-maintenance"
                className="inline-flex h-12 min-w-0 items-center justify-center gap-2 rounded-xl border border-white/40 bg-white/5 px-5 text-[15px] font-semibold text-white backdrop-blur-sm transition-colors hover:bg-white/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white sm:px-7">
                <Wrench className="h-[18px] w-[18px] shrink-0" />{L('طلب صيانة', 'Request service')}
              </Link>
            </div>
          </div>
        </div>

        {!prefersReducedMotion && !mediaFailed && (
          <button
            onClick={togglePlay}
            className="absolute top-4 end-4 z-20 grid h-11 w-11 place-items-center rounded-full border border-white/20 bg-black/40 text-white backdrop-blur-md transition-colors hover:bg-black/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white md:top-auto md:bottom-6"
            aria-label={isPlaying ? (lang === 'ar' ? 'إيقاف الحركة مؤقتاً' : 'Pause motion') : (lang === 'ar' ? 'تشغيل الحركة' : 'Play motion')}
            aria-pressed={!isPlaying}
            data-testid="button-hero-motion"
          >
            {isPlaying ? <Pause className="h-[18px] w-[18px] fill-current" /> : <Play className="h-[18px] w-[18px] fill-current" />}
          </button>
        )}
      </div>
    </section>
  );
}
