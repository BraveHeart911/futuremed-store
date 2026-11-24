export interface CategoryDisplayInfo {
  nameEn: string;
  nameAr: string;
}

/** The six approved catalog categories. Category tiles are typographic; no generated artwork. */
export const CATEGORY_DISPLAY_MAP: Record<string, CategoryDisplayInfo> = {
  "laser safety eyewear": { nameEn: "Laser Safety Eyewear", nameAr: "نظارات الحماية من الليزر" },
  "cryogen & cooling consumables": { nameEn: "Cryogen & Cooling Consumables", nameAr: "مستهلكات غاز التبريد Cryogen" },
  "distance gauges": { nameEn: "Distance Gauges", nameAr: "مقاييس المسافة" },
  "handpiece accessories": { nameEn: "Handpiece Accessories", nameAr: "ملحقات القبضات" },
  "laser optical consumables": { nameEn: "Laser Optical Consumables", nameAr: "المستهلكات البصرية لأجهزة الليزر" },
  "water filtration & di components": { nameEn: "Water Filtration & DI Components", nameAr: "مكونات فلترة المياه وDI" },
};

export function getCategoryDisplay(categoryName: string | null | undefined): CategoryDisplayInfo {
  if (!categoryName) return { nameEn: "Uncategorized", nameAr: "بدون فئة" };
  return CATEGORY_DISPLAY_MAP[categoryName.trim().toLowerCase()] ?? { nameEn: categoryName, nameAr: categoryName };
}
