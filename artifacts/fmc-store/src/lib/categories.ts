import React from 'react';
import {
  IconSpareParts,
  IconConsumables,
  IconGasProducts,
  IconHandpiece,
  IconFilters,
  IconCooling,
  IconMaintenance,
  IconSafety
} from "@/components/category-icons";

export interface CategoryDisplayInfo {
  nameEn: string;
  nameAr: string;
  icon: React.ElementType;
}

export const CATEGORY_DISPLAY_MAP: Record<string, CategoryDisplayInfo> = {
  "laser machine spare parts": {
    nameEn: "Laser Machine Spare Parts",
    nameAr: "قطع غيار أجهزة الليزر",
    icon: IconSpareParts,
  },
  "laser consumables": {
    nameEn: "Laser Consumables",
    nameAr: "مستهلكات الليزر",
    icon: IconConsumables,
  },
  "dcd gas products": {
    nameEn: "DCD Gas Products",
    nameAr: "غاز التبريد DCD",
    icon: IconGasProducts,
  },
  "handpieces & accessories": {
    nameEn: "Handpieces & Accessories",
    nameAr: "قبضات الليزر وملحقاتها",
    icon: IconHandpiece,
  },
  "filters & tubes": {
    nameEn: "Filters & Tubes",
    nameAr: "الفلاتر والأنابيب",
    icon: IconFilters,
  },
  "cooling system parts": {
    nameEn: "Cooling System Parts",
    nameAr: "قطع أنظمة التبريد",
    icon: IconCooling,
  },
  "maintenance kits": {
    nameEn: "Maintenance Kits",
    nameAr: "أطقم الصيانة",
    icon: IconMaintenance,
  },
  "safety accessories": {
    nameEn: "Safety Accessories",
    nameAr: "ملحقات السلامة",
    icon: IconSafety,
  }
};

export function getCategoryDisplay(categoryName: string): CategoryDisplayInfo {
  if (!categoryName) {
    return { nameEn: "Unknown", nameAr: "غير معروف", icon: IconSpareParts };
  }
  const normalized = categoryName.trim().toLowerCase();
  const info = CATEGORY_DISPLAY_MAP[normalized];
  return info || { 
    nameEn: categoryName, 
    nameAr: categoryName, 
    icon: IconSpareParts 
  };
}
