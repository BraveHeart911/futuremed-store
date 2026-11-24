const groups: Record<string, number> = {
  "noir-fitover-white": 4, "noir-shieldfit": 7, "noir-fitover-black": 4,
  "window-holder-gentle-pro": 4, "candela-cryogen-1000gm": 4,
  "candela-distance-gauge-15mm": 5, "candela-distance-gauge-20mm": 6,
  "candela-distance-gauge-22mm": 5, "candela-distance-gauge-24mm": 15,
  "candela-distance-gauge-26mm": 6, "clarity-ii-cryogen-780gm": 5,
};
// Exact manifest-owned URLs only. No arbitrary filesystem paths or hosts.
export const rebuildImageUrls = Object.entries(groups).flatMap(([slug, count]) =>
  Array.from({ length: count }, (_, i) =>
    `/product-images/rebuild/assets/${slug}/${String(i + 1).padStart(2, "0")}-${i ? "gallery" : "primary"}.webp`));
