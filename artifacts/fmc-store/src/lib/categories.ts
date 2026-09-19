// Using dynamically generated category images
import handpieceImg from "@/assets/categories/handpiece.jpg";
import dcdCanisterImg from "@/assets/categories/dcd-canister.jpg";
import flashLampImg from "@/assets/categories/flash-lamp.jpg";
import sparePartImg from "@/assets/categories/spare-part.jpg";
import filterTubeImg from "@/assets/categories/filter-tube.jpg";
import coolingComponentsImg from "@/assets/categories/cooling-components.jpg";
import maintenanceKitImg from "@/assets/categories/maintenance-kit.jpg";
import safetyGogglesImg from "@/assets/categories/safety-goggles.jpg";

export interface CategoryDisplayInfo {
  nameEn: string;
  nameAr: string;
  imageUrl: string;
}

export const CATEGORY_DISPLAY_MAP: Record<string, CategoryDisplayInfo> = {
  "laser machine spare parts": {
    nameEn: "Laser Machine Spare Parts",
    nameAr: "قطع غيار أجهزة الليزر",
    imageUrl: sparePartImg,
  },
  "laser consumables": {
    nameEn: "Laser Consumables",
    nameAr: "مستهلكات الليزر",
    imageUrl: flashLampImg,
  },
  "dcd gas products": {
    nameEn: "DCD Gas Products",
    nameAr: "غاز التبريد DCD",
    imageUrl: dcdCanisterImg,
  },
  "handpieces & accessories": {
    nameEn: "Handpieces & Accessories",
    nameAr: "قبضات الليزر وملحقاتها",
    imageUrl: handpieceImg,
  },
  "filters & tubes": {
    nameEn: "Filters & Tubes",
    nameAr: "الفلاتر والأنابيب",
    imageUrl: filterTubeImg,
  },
  "cooling system parts": {
    nameEn: "Cooling System Parts",
    nameAr: "قطع أنظمة التبريد",
    imageUrl: coolingComponentsImg,
  },
  "maintenance kits": {
    nameEn: "Maintenance Kits",
    nameAr: "أطقم الصيانة",
    imageUrl: maintenanceKitImg,
  },
  "safety accessories": {
    nameEn: "Safety Accessories",
    nameAr: "ملحقات السلامة",
    imageUrl: safetyGogglesImg,
  }
};

export function getCategoryDisplay(categoryName: string): CategoryDisplayInfo {
  if (!categoryName) {
    return { nameEn: "Unknown", nameAr: "غير معروف", imageUrl: sparePartImg };
  }
  const normalized = categoryName.trim().toLowerCase();
  const info = CATEGORY_DISPLAY_MAP[normalized];
  return info || { 
    nameEn: categoryName, 
    nameAr: categoryName, 
    imageUrl: sparePartImg
  };
}
