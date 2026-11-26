import { useL } from "@/lib/l";

const base = import.meta.env.BASE_URL;
/** Both files are crops of the owner-supplied FMC logo (no redrawing): horizontal lockup and text-only wordmark. */
export const logoHorizontal = `${base}brand/fmc_logo_horizontal.png`;
export const logoWordmark = `${base}brand/fmc_logo_horizontal.png`.replace("fmc_logo_horizontal", "fmc_wordmark");

/**
 * The authentic FMC lockup (circular heartbeat-and-arrow mark + Arabic/English name) at every width; it is never
 * reduced to text only. Phones size it to the space left by the header controls.
 */
export function BrandLogo({ variant = "responsive", className = "" }: { variant?: "responsive" | "full"; className?: string }) {
  const L = useL();
  const alt = L("شركة مستقبل الطب التجارية — Future Med Company", "Future Med Company — شركة مستقبل الطب التجارية");
  if (variant === "full") return <img src={logoHorizontal} alt={alt} className={`w-auto object-contain ${className}`} width={970} height={160} />;
  return (
    <img src={logoHorizontal} alt={alt} width={970} height={160}
      className={`block h-auto max-h-[34px] w-auto max-w-full object-contain min-[380px]:max-h-[38px] md:max-h-[44px] ${className}`} />
  );
}
