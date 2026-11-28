import { useEffect, useRef, useState } from "react";
import { Pause, Play } from "lucide-react";
import { useL } from "@/lib/l";

// Owner-approved film (FMC_Hero_Final.mp4). Master kept byte-identical in media-masters/hero.
// Served from public/media/hero, all with the same 484 frames, sequence and colours as the master:
//  - 1080 mp4: lossless remux of the master (identical H.264 stream, index moved to the front for fast start)
//  - 720 mp4: phone-sized H.264 encode of the master
//  - 1080 webm: VP9 encode for browsers without H.264
//  - poster: exact first frame
const HERO_BASE = `${import.meta.env.BASE_URL}media/hero/`;
export const film = {
  mp4_1080: `${HERO_BASE}fmc-hero-final-v1-1080.mp4`,
  mp4_720: `${HERO_BASE}fmc-hero-final-v1-720.mp4`,
  webm_1080: `${HERO_BASE}fmc-hero-final-v1-1080.webm`,
  poster: `${HERO_BASE}fmc-hero-final-v1-poster.jpg`,
};
// Homepage-only partial refinement: treatment removed, actual Clarity canister added.
// Human removal in the two existing maintenance scenes remains blocked by missing clean references.
// Previous master and delivery files remain intact; no claim of a seamless hard-cut loop.
const CORRECTED_BASE = `${import.meta.env.BASE_URL}media/hero-canister-owner-20261128/`;
export const correctedHeroFilm = {
  mp4_1080: `${CORRECTED_BASE}fmc-hero-refined-1080.mp4`,
  mp4_720: `${CORRECTED_BASE}fmc-hero-refined-720.mp4`,
  webm_1080: `${CORRECTED_BASE}fmc-hero-refined-1080.webm`,
  poster: `${CORRECTED_BASE}fmc-hero-refined-poster.jpg`,
};

function useReducedMotion() {
  const [reduced, setReduced] = useState(true);
  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReduced(mq.matches);
    const on = (e: MediaQueryListEvent) => setReduced(e.matches);
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);
  return reduced;
}

/**
 * Plays the approved film inside an exact 16:9 box with object-contain, so the whole frame is always visible.
 * `startAt` plays only the part of the film from that second to its end, looping within it (used for the maintenance
 * sequence); the file itself is never cut or re-encoded. Pauses off-screen and in background tabs; reduced motion
 * shows the still `poster` with no motion control.
 */
export function FilmPlayer({ startAt = 0, sources = film, poster = sources.poster, alt, label, testId, videoTestId, controlTestId, className = "", eager = false }: {
  sources?: typeof film;
  startAt?: number; poster?: string; alt: string; label: string; testId?: string; videoTestId?: string; controlTestId?: string; className?: string; eager?: boolean;
}) {
  const L = useL();
  const ref = useRef<HTMLVideoElement>(null);
  const reduced = useReducedMotion();
  const [playing, setPlaying] = useState(true);
  const [failed, setFailed] = useState(false);
  const still = reduced || failed;

  useEffect(() => {
    const v = ref.current;
    if (!v || still) return;
    const io = new IntersectionObserver(([e]) => {
      if (e.isIntersecting) { if (playing && !document.hidden) v.play().catch(() => setPlaying(false)); }
      else v.pause();
    }, { threshold: 0.15 });
    io.observe(v);
    const onVis = () => {
      if (document.hidden) v.pause();
      else if (playing) { const r = v.getBoundingClientRect(); if (r.top < innerHeight && r.bottom > 0) v.play().catch(() => setPlaying(false)); }
    };
    document.addEventListener("visibilitychange", onVis);
    return () => { io.disconnect(); document.removeEventListener("visibilitychange", onVis); };
  }, [playing, still]);

  // Segment playback: keep the playhead inside [startAt, end] and loop back to startAt.
  useEffect(() => {
    const v = ref.current;
    if (!v || still || startAt <= 0) return;
    const clamp = () => { if (v.currentTime < startAt - 0.05) v.currentTime = startAt; };
    const loop = () => { v.currentTime = startAt; if (playing) v.play().catch(() => {}); };
    v.addEventListener("loadedmetadata", clamp); v.addEventListener("timeupdate", clamp); v.addEventListener("ended", loop);
    if (v.readyState >= 1) clamp();
    return () => { v.removeEventListener("loadedmetadata", clamp); v.removeEventListener("timeupdate", clamp); v.removeEventListener("ended", loop); };
  }, [startAt, playing, still]);

  const toggle = () => {
    const v = ref.current; if (!v) return;
    if (playing) { v.pause(); setPlaying(false); } else { v.play().catch(() => {}); setPlaying(true); }
  };
  const frag = startAt > 0 ? `#t=${startAt}` : "";
  const media = "absolute inset-0 h-full w-full object-contain";

  return (
    <div className={`relative aspect-video w-full overflow-hidden bg-black ${className}`} data-testid={testId}>
      {still ? (
        <img src={poster} alt={alt} className={media} width={1920} height={1080} decoding="async" fetchPriority={eager ? "high" : "auto"} loading={eager ? "eager" : "lazy"} />
      ) : (
        <video ref={ref} poster={poster} className={media} autoPlay muted playsInline disablePictureInPicture disableRemotePlayback
          loop={startAt <= 0} preload={eager ? "auto" : "metadata"} width={1920} height={1080} aria-label={label}
          // A <source> skipped for its media query also fires "error"; only fall back once no source is playable.
          onError={(e) => { const el = e.currentTarget; if (el.error || el.networkState === HTMLMediaElement.NETWORK_NO_SOURCE) setFailed(true); }}
          data-testid={videoTestId}>
          <source src={sources.mp4_720 + frag} media="(max-width: 767px)" type='video/mp4; codecs="avc1.4D401F"' />
          <source src={sources.mp4_1080 + frag} type='video/mp4; codecs="avc1.4D4028"' />
          <source src={sources.webm_1080 + frag} type='video/webm; codecs="vp9"' />
        </video>
      )}
      {!still && (
        <button type="button" onClick={toggle} data-testid={controlTestId}
          className="absolute bottom-2.5 end-2.5 z-20 grid h-10 w-10 place-items-center rounded-full border border-white/25 bg-black/45 text-white backdrop-blur-md transition-colors hover:bg-black/65 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
          aria-label={playing ? L("إيقاف الحركة مؤقتاً", "Pause motion") : L("تشغيل الحركة", "Play motion")} aria-pressed={!playing}>
          {playing ? <Pause className="h-4 w-4 fill-current" /> : <Play className="h-4 w-4 fill-current" />}
        </button>
      )}
    </div>
  );
}
