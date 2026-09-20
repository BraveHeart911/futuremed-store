import React, { useRef, useState, useEffect } from 'react';
import { Link } from 'wouter';
import { Button } from '@/components/ui/button';
import { useI18n } from '@/lib/i18n';
import { Play, Pause } from 'lucide-react';

import heroVideo from '@/assets/hero-motion.mp4';
import heroVideoWebm from '@/assets/hero-motion.webm';
import heroImageFallback from '@/assets/hero-fallback.jpg';

export function HeroSection() {
  const { t, lang, dir } = useI18n();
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
        if (rect.top < window.innerHeight && rect.bottom > 0) {
          video.play().catch(() => setIsPlaying(false));
        }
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

  return (
    <section className="relative isolate w-full min-h-[680px] md:min-h-[640px] md:h-[82vh] md:max-h-[900px] overflow-hidden bg-[#172a23] flex items-center">
      {/* Background Media */}
      <div className="absolute inset-0 z-0 bg-[#8c9a89]">
        <div
          aria-hidden="true"
          className="absolute -inset-12 bg-cover bg-center blur-3xl opacity-40"
          style={{ backgroundImage: `url(${heroImageFallback})` }}
        />
        {prefersReducedMotion || mediaFailed ? (
          <img
            src={heroImageFallback}
            alt={lang === 'ar' ? 'قبضة ليزر تجميلي' : 'Premium Cosmetic Laser Handpiece'}
            className="absolute inset-0 w-full h-full object-contain object-[center_15%] md:object-center"
            fetchPriority="high"
            decoding="async"
          />
        ) : (
          <video
            ref={videoRef}
            poster={heroImageFallback}
            className="absolute inset-0 w-full h-full object-contain object-[center_15%] md:object-center"
            loop
            muted
            playsInline
            preload="metadata"
            onError={() => setMediaFailed(true)}
            aria-label={lang === 'ar' ? 'لقطة سينمائية لقبضة ليزر مع رذاذ تبريد' : 'Cinematic shot of laser handpiece with cooling mist'}
          >
            <source src={heroVideoWebm} type="video/webm" />
            <source src={heroVideo} type="video/mp4" />
          </video>
        )}
      </div>

      {/* Localized Gradient Overlay for Readability */}
      <div className="absolute inset-0 z-0 pointer-events-none bg-gradient-to-t from-[#0c1c15]/95 via-[#0c1c15]/55 to-[#0c1c15]/10 md:hidden" />
      <div className={`hidden md:block absolute inset-0 z-0 pointer-events-none ${isRtl ? 'bg-gradient-to-l' : 'bg-gradient-to-r'} from-[#0c1c15]/95 via-[#0c1c15]/65 to-[#0c1c15]/10`} />

      {/* Text Content */}
      <div className="relative z-10 w-full px-6 md:px-12 lg:px-20 pt-40 pb-24 md:pt-16 md:pb-24">
        <div className="w-full max-w-xl md:max-w-md lg:max-w-xl xl:max-w-2xl space-y-6">
          <div className="inline-block px-3 py-1 rounded-full bg-primary/20 text-white border border-white/30 text-xs font-semibold tracking-wider uppercase mb-2 backdrop-blur-sm shadow-sm">
            {lang === 'ar' ? 'Future Med Company' : 'Medical laser supplies'}
          </div>
          <h1 className="text-4xl md:text-5xl lg:text-6xl font-bold tracking-tight leading-tight text-white drop-shadow-md">
            {t('hero.title')}
          </h1>
          <p className="text-xl md:text-2xl text-white font-medium leading-relaxed max-w-xl">
            {t('hero.subtitle')}
          </p>
          <p className="text-base md:text-lg text-zinc-200 leading-relaxed max-w-xl">
            {t('hero.introduction')}
          </p>
          <div className="pt-6">
            <Link href="/shop">
              <Button size="lg" className="w-full sm:w-auto text-base md:text-lg px-10 h-14 bg-primary hover:bg-primary/90 text-primary-foreground border-0 shadow-lg shadow-primary/25 transition-all hover:scale-105 rounded-full">
                {t('hero.cta.shop')}
              </Button>
            </Link>
          </div>
        </div>
      </div>

      {/* Play/Pause Control */}
      {!prefersReducedMotion && !mediaFailed && (
        <button
          onClick={togglePlay}
          className={`absolute bottom-6 ${isRtl ? 'left-6' : 'right-6'} z-20 p-3 rounded-full bg-black/40 hover:bg-black/60 text-white backdrop-blur-md transition-colors outline-none focus-visible:ring-2 focus-visible:ring-primary border border-white/10`}
          aria-label={isPlaying ? (lang === 'ar' ? 'إيقاف الحركة مؤقتاً' : 'Pause motion') : (lang === 'ar' ? 'تشغيل الحركة' : 'Play motion')}
          aria-pressed={!isPlaying}
        >
          {isPlaying ? <Pause className="w-5 h-5 fill-current" /> : <Play className="w-5 h-5 fill-current" />}
        </button>
      )}
    </section>
  );
}
