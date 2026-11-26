import { useEffect, useMemo, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Expand, Package, X, ZoomIn, ZoomOut } from "lucide-react";
import type { Product } from "@workspace/api-client-react";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { useI18n } from "@/lib/i18n";
import { useL } from "@/lib/l";
import { useDraftPreview } from "@/lib/draft-preview";

type Img = { url: string; alt: string };

export function galleryImages(product: Product, name: string, preview = false): Img[] {
  const media = (product.media ?? [])
    .filter((m) => m.type === "image" && (preview || m.publication === "published"))
    .sort((a, b) => Number(b.primary) - Number(a.primary) || a.order - b.order);
  if (media.length) return media.map((m, i) => ({ url: m.url, alt: m.alt || `${name} ${i + 1}` }));
  return product.imageUrl ? [{ url: product.imageUrl, alt: name }] : [];
}

export function ProductGallery({ product, name }: { product: Product; name: string }) {
  const preview=useDraftPreview();
  const { dir } = useI18n();
  const L = useL();
  const images = useMemo(() => galleryImages(product, name,preview), [product, name,preview]);
  const [idx, setIdx] = useState(0);
  const [open, setOpen] = useState(false);
  const [zoom, setZoom] = useState(false);
  const [origin, setOrigin] = useState("50% 50%");
  const touch = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => setIdx(0), [product.id]);
  useEffect(() => setZoom(false), [idx, open]);

  /** Horizontal swipe: in RTL a swipe toward the start edge (right) still means "next". */
  const swipe = {
    onTouchStart: (e: React.TouchEvent) => { touch.current = { x: e.touches[0].clientX, y: e.touches[0].clientY }; },
    onTouchEnd: (e: React.TouchEvent) => {
      const s0 = touch.current; touch.current = null;
      if (!s0 || images.length < 2 || zoom) return;
      const dx = e.changedTouches[0].clientX - s0.x, dy = e.changedTouches[0].clientY - s0.y;
      if (Math.abs(dx) < 40 || Math.abs(dx) < Math.abs(dy) * 1.2) return;
      const towardLeft = dx < 0;
      go(towardLeft === (dir !== "rtl") ? 1 : -1);
    },
  };

  const go = (d: number) => setIdx((i) => (i + d + images.length) % images.length);
  const Prev = dir === "rtl" ? ChevronRight : ChevronLeft;
  const Next = dir === "rtl" ? ChevronLeft : ChevronRight;

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight") go(dir === "rtl" ? -1 : 1);
      if (e.key === "ArrowLeft") go(dir === "rtl" ? 1 : -1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  if (!images.length) {
    return (
      <div className="fm-plate grid aspect-[4/3] place-items-center rounded-2xl border text-muted-foreground md:aspect-[5/4]" data-testid="status-no-image">
        <div className="flex flex-col items-center gap-3"><Package className="h-14 w-14 opacity-25" /><span className="text-sm">{L("لا توجد صورة منشورة", "No published image")}</span></div>
      </div>
    );
  }

  const cur = images[idx];
  return (
    <div className="flex flex-col gap-3">
      <div className="fm-corners-md -mx-4 sm:mx-0"><div className="relative aspect-[4/3] overflow-hidden border-y border-border/70 bg-white touch-pan-y sm:rounded-2xl sm:border md:aspect-[5/4]" {...swipe} data-testid="gallery-main">
        <button type="button" onClick={() => setOpen(true)} className="h-full w-full cursor-zoom-in" aria-label={L("تكبير الصورة", "Enlarge image")} data-testid="button-open-lightbox">
          <img src={cur.url} alt={cur.alt} className="h-full w-full object-contain p-[3%]" />
        </button>
        <span className="pointer-events-none absolute top-3 end-3 grid h-9 w-9 place-items-center rounded-full border bg-white/90 text-primary"><Expand className="h-4 w-4" /></span>
        {images.length > 1 && (
          <>
            <button type="button" onClick={() => go(-1)} aria-label={L("السابق", "Previous")} className="absolute top-1/2 start-3 -translate-y-1/2 grid h-11 w-11 place-items-center rounded-full border bg-white/90 shadow-sm hover:bg-white" data-testid="button-gallery-prev"><Prev className="h-5 w-5" /></button>
            <button type="button" onClick={() => go(1)} aria-label={L("التالي", "Next")} className="absolute top-1/2 end-3 -translate-y-1/2 grid h-11 w-11 place-items-center rounded-full border bg-white/90 shadow-sm hover:bg-white" data-testid="button-gallery-next"><Next className="h-5 w-5" /></button>
            <span className="fm-num absolute bottom-3 start-1/2 -translate-x-1/2 rtl:translate-x-1/2 rounded-full border bg-white/90 px-2.5 py-0.5 text-xs" dir="ltr">{String(idx + 1).padStart(2, "0")} / {String(images.length).padStart(2, "0")}</span>
          </>
        )}
      </div></div>
      {images.length > 1 && (
        <div className="flex gap-2 overflow-x-auto hide-scrollbar pb-1 pt-1" role="tablist" aria-label={L("صور المنتج", "Product images")}>
          {images.map((im, i) => (
            <button key={im.url + i} type="button" role="tab" aria-selected={i === idx} onClick={() => setIdx(i)} data-testid={`button-thumb-${i}`}
              className={`bg-white h-16 w-16 shrink-0 overflow-hidden rounded-xl border-2 transition-all sm:h-[76px] sm:w-[76px] ${i === idx ? "border-primary" : "border-transparent opacity-70 hover:opacity-100"}`}>
              <img src={im.url} alt={im.alt} loading="lazy" className="h-full w-full object-contain p-1.5 mix-blend-multiply" />
            </button>
          ))}
        </div>
      )}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-[min(96vw,1100px)] w-full p-0 bg-background border-0 overflow-hidden [&>button]:hidden">
          <DialogTitle className="sr-only">{name}</DialogTitle>
          <DialogDescription className="sr-only">{L(`صورة ${idx + 1} من ${images.length}`, `Image ${idx + 1} of ${images.length}`)}</DialogDescription>
          <div className="relative h-[80dvh] bg-white overflow-hidden touch-pan-y" {...swipe}>
            <img src={cur.url} alt={cur.alt} data-testid="img-lightbox"
              onClick={(e) => { const r = e.currentTarget.getBoundingClientRect(); setOrigin(`${((e.clientX - r.left) / r.width) * 100}% ${((e.clientY - r.top) / r.height) * 100}%`); setZoom((z) => !z); }}
              style={{ transformOrigin: origin }}
              className={`h-full w-full object-contain p-4 transition-transform duration-300 ${zoom ? "scale-[2.2] cursor-zoom-out" : "cursor-zoom-in"}`} />
            <button type="button" onClick={() => setZoom((z) => !z)} aria-pressed={zoom} aria-label={zoom ? L("تصغير", "Zoom out") : L("تكبير", "Zoom in")} className="absolute bottom-3 end-3 grid h-11 w-11 place-items-center rounded-full border bg-background" data-testid="button-lightbox-zoom">{zoom ? <ZoomOut className="h-5 w-5" /> : <ZoomIn className="h-5 w-5" />}</button>
            <button type="button" onClick={() => setOpen(false)} aria-label={L("إغلاق", "Close")} className="absolute top-3 end-3 z-10 grid h-11 w-11 place-items-center rounded-full border bg-background" data-testid="button-close-lightbox"><X className="h-5 w-5" /></button>
            {images.length > 1 && (
              <>
                <button type="button" onClick={() => go(-1)} aria-label={L("السابق", "Previous")} className="absolute top-1/2 start-3 -translate-y-1/2 grid h-11 w-11 place-items-center rounded-full border bg-background"><Prev className="h-5 w-5" /></button>
                <button type="button" onClick={() => go(1)} aria-label={L("التالي", "Next")} className="absolute top-1/2 end-3 -translate-y-1/2 grid h-11 w-11 place-items-center rounded-full border bg-background"><Next className="h-5 w-5" /></button>
              </>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
