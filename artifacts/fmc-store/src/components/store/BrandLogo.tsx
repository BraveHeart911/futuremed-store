import { useL } from "@/lib/l";

const base = import.meta.env.BASE_URL;
/** Both files are crops of the owner-supplied FMC logo (no redrawing): horizontal lockup and text-only wordmark. */
export const logoHorizontal = `${base}brand/fmc_logo_horizontal.png`;
export const logoWordmark = `${base}brand/fmc_logo_horizontal.png`.replace("fmc_logo_horizontal", "fmc_wordmark");

/**
 * Responsive brand lockup. Narrow phones show the text wordmark (Arabic + English) at a readable size;
 * from 430px the full lockup with the mark is shown.
 */
export function BrandLogo({ variant = "responsive", className = "" }: { variant?: "responsive" | "full"; className?: string }) {
  const L = useL();
  const alt = L("شركة مستقبل الطب التجارية — Future Med Company", "Future Med Company — شركة مستقبل الطب التجارية");
  if (variant === "full") return <img src={logoHorizontal} alt={alt} className={`w-auto object-contain ${className}`} width={970} height={160} />;
  return (
    <picture className={`block ${className}`}>
      <source media="(min-width: 430px)" srcSet={logoHorizontal} width={970} height={160} />
      <img src={logoWordmark} alt={alt} width={703} height={120} className="h-[30px] w-auto max-w-full object-contain min-[430px]:h-[38px] md:h-[44px]" />
    </picture>
  );
}
