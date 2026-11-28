import { useRef } from "react";
import { Camera, ImagePlus, RefreshCw, X } from "lucide-react";
import { useL } from "@/lib/l";

export type Photo = { id: number; file: File; url: string };
export const MAX_PHOTOS = 3;
const MAX_EACH = 4 * 1024 * 1024;
const MAX_TOTAL = 8 * 1024 * 1024;
const TYPES = ["image/jpeg", "image/png", "image/webp"];
let seq = 0;

export function PhotoField({ photos, setPhotos, error, setError, disabled }: {
  photos: Photo[]; setPhotos: (p: Photo[]) => void; error: string | null; setError: (e: string | null) => void; disabled?: boolean;
}) {
  const L = useL();
  const pickRef = useRef<HTMLInputElement>(null);
  const camRef = useRef<HTMLInputElement>(null);
  const replRef = useRef<HTMLInputElement>(null);
  const replIdx = useRef<number>(-1);

  const check = (files: File[], base: Photo[]) => {
    for (const f of files) {
      if (!TYPES.includes(f.type)) return L("الصيغ المسموحة: JPG أو PNG أو WebP.", "Allowed formats: JPG, PNG or WebP.");
      if (f.size === 0 || f.size > MAX_EACH) return L("يجب أن تكون الصورة غير فارغة وألا تتجاوز 4 ميجابايت.", "Photos must be non-empty and 4 MB or less.");
    }
    if (base.length + files.length > MAX_PHOTOS) return L("الحد الأقصى 3 صور.", "Up to 3 photos.");
    const total = [...base.map((p) => p.file), ...files].reduce((s, f) => s + f.size, 0);
    if (total > MAX_TOTAL) return L("مجموع الصور يجب ألا يتجاوز 8 ميجابايت.", "Photos must total 8 MB or less.");
    return null;
  };

  const add = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    e.target.value = "";
    if (!files.length) return;
    const err = check(files, photos);
    setError(err);
    if (err) return;
    setPhotos([...photos, ...files.map((file) => ({ id: ++seq, file, url: URL.createObjectURL(file) }))]);
  };
  const replace = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    e.target.value = "";
    const i = replIdx.current;
    if (!f || i < 0 || !photos[i]) return;
    const err = check([f], photos.filter((_, j) => j !== i));
    setError(err);
    if (err) return;
    URL.revokeObjectURL(photos[i].url);
    setPhotos(photos.map((p, j) => (j === i ? { id: ++seq, file: f, url: URL.createObjectURL(f) } : p)));
  };
  const remove = (i: number) => {
    URL.revokeObjectURL(photos[i].url);
    setPhotos(photos.filter((_, j) => j !== i));
    setError(null);
  };
  const full = photos.length >= MAX_PHOTOS;
  const btn = "fm-btn fm-btn-outline min-h-[44px] flex-1 text-sm sm:flex-none";

  return (
    <fieldset className="space-y-2" aria-describedby="m-photos-hint" disabled={disabled}>
      <legend className="text-sm font-medium">{L("صور العطل", "Fault photos")} <span className="font-normal text-muted-foreground">({L("اختياري حتى 3", "optional, up to 3")})</span></legend>
      <p id="m-photos-hint" className="text-xs text-muted-foreground">JPG · PNG · WebP — {L("4 ميجابايت للصورة، 8 ميجابايت إجمالًا. تُرسل الصور كما هي دون تعديل.", "4 MB each, 8 MB total. Photos are sent as-is, unaltered.")}</p>
      <div className="flex flex-wrap gap-2">
        <button type="button" disabled={full || disabled} onClick={() => pickRef.current?.click()} className={`${btn} focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary`}><ImagePlus className="h-4 w-4" />{L("اختيار صور", "Choose photos")}</button>
        <input ref={pickRef} id="m-photos" type="file" accept="image/jpeg,image/png,image/webp" multiple disabled={full} onChange={add} className="sr-only" tabIndex={-1} aria-label={L("اختيار صور العطل", "Choose fault photos")} data-testid="input-maintenance-photos" aria-invalid={!!error} aria-describedby={error ? "m-photos-err" : undefined} />
        <button type="button" disabled={full || disabled} onClick={() => camRef.current?.click()} className={`${btn} focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary`}><Camera className="h-4 w-4" />{L("التقاط بالكاميرا", "Take photo")}</button>
        <input ref={camRef} id="m-camera" type="file" accept="image/jpeg,image/png,image/webp" capture="environment" disabled={full} onChange={add} className="sr-only" tabIndex={-1} aria-label={L("التقاط صورة العطل", "Take fault photo")} data-testid="input-maintenance-camera" />
        <input ref={replRef} type="file" accept="image/jpeg,image/png,image/webp" onChange={replace} className="sr-only" tabIndex={-1} aria-hidden="true" />
      </div>
      {error && <p id="m-photos-err" role="alert" className="text-xs text-destructive">{error}</p>}
      {photos.length > 0 && (
        <ul className="grid grid-cols-3 gap-2">
          {photos.map((p, i) => (
            <li key={p.id} className="overflow-hidden rounded-xl border bg-[hsl(var(--plate))]">
              <img src={p.url} alt={L(`الصورة ${i + 1}`, `Photo ${i + 1}`)} className="aspect-square w-full object-contain" />
              <div className="grid grid-cols-2 border-t">
                <button type="button" onClick={() => { replIdx.current = i; replRef.current?.click(); }} aria-label={L(`استبدال الصورة ${i + 1}`, `Replace photo ${i + 1}`)} data-testid={`button-maintenance-photo-replace-${i}`} className="grid min-h-[44px] place-items-center text-primary hover:bg-secondary focus-visible:outline-2 focus-visible:outline-[hsl(var(--ring))]"><RefreshCw className="h-4 w-4" /></button>
                <button type="button" onClick={() => remove(i)} aria-label={L(`حذف الصورة ${i + 1}`, `Remove photo ${i + 1}`)} data-testid={`button-maintenance-photo-remove-${i}`} className="grid min-h-[44px] place-items-center border-s text-destructive hover:bg-destructive/10 focus-visible:outline-2 focus-visible:outline-[hsl(var(--ring))]"><X className="h-4 w-4" /></button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </fieldset>
  );
}

export function toBase64(file: File): Promise<string> {
  return new Promise((res, rej) => {
    const r = new FileReader();
    r.onload = () => { const s = String(r.result); res(s.slice(s.indexOf(",") + 1)); };
    r.onerror = () => rej(r.error);
    r.readAsDataURL(file);
  });
}
