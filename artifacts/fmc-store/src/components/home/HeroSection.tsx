import React, { useRef, useState, useEffect } from 'react';
import { Link } from 'wouter';
import { Button } from '@/components/ui/button';
import { useI18n } from '@/lib/i18n';
import { Play, Pause } from 'lucide-react';

import heroVideo from '@/assets/hero-motion.mp4';
import heroVideoWebm from '@/assets/hero-motion.webm';
import heroImageFallback from '@/assets/hero-cosmetic-laser-v2.jpg';

export function HeroSection() {
  const { t, lang } = useI18n();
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
        // Only play if it's currently intersecting, handled by observer mostly, 
        // but we can just check if we want to resume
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

  return (
    <section className="relative w-full bg-[#f8faf8] dark:bg-zinc-950 flex flex-col-reverse md:grid md:grid-cols-2 md:h-[80vh] md:min-h-[600px] overflow-hidden">
      {/* Text Content */}
      <div className="flex flex-col justify-center px-6 py-12 md:px-12 lg:px-20 z-10 h-full relative bg-white/50 dark:bg-zinc-950/50 backdrop-blur-sm md:backdrop-blur-none md:bg-transparent">
        <div className="max-w-xl space-y-6">
          <div className="inline-block px-3 py-1 rounded-full bg-primary/10 text-primary text-xs font-semibold tracking-wider uppercase mb-2">
            Future Med Company
          </div>
          <h1 className="text-4xl md:text-5xl lg:text-6xl font-bold tracking-tight leading-tight text-foreground">
            {t('hero.title')}
          </h1>
          <p className="text-base md:text-xl text-muted-foreground font-light leading-relaxed">
            {t('hero.subtitle')}
          </p>
          <div className="pt-4">
            <Link href="/shop">
              <Button size="lg" className="w-full sm:w-auto text-base md:text-lg px-8 h-14 bg-primary hover:bg-primary/90 text-primary-foreground border-0 shadow-lg transition-transform hover:scale-105">
                {t('hero.cta.shop')}
              </Button>
            </Link>
          </div>
        </div>
      </div>

      {/* Media Panel */}
      <div className="relative w-full h-[350px] sm:h-[400px] md:h-full overflow-hidden bg-zinc-100 dark:bg-zinc-900 group">
        {prefersReducedMotion || mediaFailed ? (
          <img
            src={heroImageFallback}
            alt="Premium Cosmetic Laser Handpiece"
            className="w-full h-full object-cover object-[center_top] md:object-center"
            fetchPriority="high"
            decoding="async"
          />
        ) : (
          <>
            <video
              ref={videoRef}
              poster={heroImageFallback}
              className="w-full h-full object-cover object-[center_top] md:object-center"
              loop
              muted
              playsInline
              preload="metadata"
              onError={() => setMediaFailed(true)}
              aria-label={lang === 'ar' ? 'لقطة لقبضة ليزر مع رذاذ تبريد' : 'Laser handpiece with cooling mist'}
            >
              <source src={heroVideoWebm} type="video/webm" />
              <source src={heroVideo} type="video/mp4" />
            </video>
            {/* Play/Pause Control */}
            <button
              onClick={togglePlay}
               className="absolute bottom-4 end-4 z-20 p-3 rounded-full bg-black/60 hover:bg-black/80 text-white backdrop-blur-md transition-colors outline-none focus-visible:ring-2 focus-visible:ring-primary"
               aria-label={isPlaying ? (lang === 'ar' ? 'إيقاف الحركة مؤقتاً' : 'Pause motion') : (lang === 'ar' ? 'تشغيل الحركة' : 'Play motion')}
               aria-pressed={!isPlaying}
            >
              {isPlaying ? <Pause className="w-5 h-5 fill-current" /> : <Play className="w-5 h-5 fill-current" />}
            </button>
          </>
        )}
        
        {/* Subtle gradient overlay to ensure text readability if it bleeds over, though we use grid */}
        <div className="absolute inset-0 bg-gradient-to-t from-black/10 to-transparent pointer-events-none" />
      </div>
    </section>
  );
}
