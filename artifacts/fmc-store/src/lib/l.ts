import { useI18n } from "@/lib/i18n";

/** Inline bilingual helper built on the existing i18n language state. Arabic is the default. */
export function useL() {
  const { lang } = useI18n();
  return (ar: string, en: string) => (lang === "ar" ? ar : en);
}

export const apiBase = import.meta.env.BASE_URL.replace(/\/$/, "");
export const logoSrc = `${import.meta.env.BASE_URL}brand/fmc_logo_cropped.png`;
