import { createElement, useEffect, useRef, useState } from "react";
import { Box, RotateCcw, ZoomIn, ZoomOut, Move3d } from "lucide-react";
import { useL } from "@/lib/l";

type ViewerEl = HTMLElement & { cameraOrbit: string; cameraTarget: string; fieldOfView: string; jumpCameraToGoal: () => void; zoom?: (steps: number) => void; loaded?: boolean };

/**
 * Self-contained GLB viewer (orbit, zoom, reset). The model-viewer bundle is loaded lazily from our own build (no CDN)
 * only when this component mounts; until it is ready, or if it fails, the 2D fallback image is shown.
 */
export function ModelViewer({ src, alt, fallback, className = "" }: { src: string; alt: string; fallback?: string | null; className?: string }) {
  const L = useL();
  const ref = useRef<ViewerEl | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "failed">("loading");

  useEffect(() => {
    let alive = true;
    import("@google/model-viewer")
      .then(() => { if (alive) setState("ready"); })
      .catch(() => { if (alive) setState("failed"); });
    return () => { alive = false; };
  }, []);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const onError = () => setState("failed");
    el.addEventListener("error", onError);
    return () => el.removeEventListener("error", onError);
  }, [state]);

  const reset = () => {
    const el = ref.current;
    if (!el) return;
    el.cameraOrbit = "auto auto auto";
    el.cameraTarget = "auto auto auto";
    el.fieldOfView = "auto";
    el.jumpCameraToGoal();
  };

  if (state !== "ready") {
    return (
      <div className={`relative grid place-items-center overflow-hidden rounded-xl bg-white ${className}`} data-testid="model-viewer-fallback">
        {fallback ? <img src={fallback} alt={alt} className="h-full w-full object-contain" /> : <Box className="h-10 w-10 text-muted-foreground" />}
        <span className="absolute bottom-2 start-2 rounded-full bg-black/60 px-2 py-0.5 text-[11px] text-white">
          {state === "loading" ? L("جارٍ تحميل النموذج ثلاثي الأبعاد…", "Loading 3D model…") : L("تعذر عرض النموذج ثلاثي الأبعاد", "3D model unavailable")}
        </span>
      </div>
    );
  }

  return (
    <div className={`relative overflow-hidden rounded-xl bg-white ${className}`} data-testid="model-viewer">
      {createElement("model-viewer", {
        ref, src, alt, "camera-controls": "", "touch-action": "pan-y", "interaction-prompt": "none", "shadow-intensity": "0.6",
        poster: fallback ?? undefined, loading: "lazy", style: { width: "100%", height: "100%", background: "#fff" },
      })}
      <span className="pointer-events-none absolute top-2 start-2 inline-flex items-center gap-1.5 rounded-full bg-white/90 px-2.5 py-1 text-[11px] text-muted-foreground shadow-sm">
        <Move3d className="h-3.5 w-3.5 text-primary" />{L("اسحب للتدوير · قرّب بإصبعين أو بالعجلة", "Drag to rotate · pinch or scroll to zoom")}
      </span>
      <div className="absolute bottom-2 end-2 flex items-center gap-1.5">
        <button type="button" onClick={() => ref.current?.zoom?.(1)} aria-label={L("تكبير", "Zoom in")} className="grid h-9 w-9 place-items-center rounded-full border bg-white/95 shadow-sm hover:bg-secondary" data-testid="button-model-zoom-in"><ZoomIn className="h-4 w-4" /></button>
        <button type="button" onClick={() => ref.current?.zoom?.(-1)} aria-label={L("تصغير", "Zoom out")} className="grid h-9 w-9 place-items-center rounded-full border bg-white/95 shadow-sm hover:bg-secondary" data-testid="button-model-zoom-out"><ZoomOut className="h-4 w-4" /></button>
        <button type="button" onClick={reset} className="inline-flex h-9 items-center gap-1.5 rounded-full border bg-white/95 px-3 text-xs font-medium shadow-sm hover:bg-secondary" data-testid="button-model-reset">
          <RotateCcw className="h-3.5 w-3.5" />{L("إعادة الضبط", "Reset view")}
        </button>
      </div>
    </div>
  );
}
