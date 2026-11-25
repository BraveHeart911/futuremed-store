import { Heart } from "lucide-react";
import { useFavorites } from "@/lib/favorites";
import { useL } from "@/lib/l";
import { useToast } from "@/hooks/use-toast";

/** Device-only favorite toggle. Disabled in Admin previews so Draft ids are never stored. */
export function FavoriteButton({ productId, name, disabled = false, size = "sm" }: { productId: number; name: string; disabled?: boolean; size?: "sm" | "md" }) {
  const fav = useFavorites();
  const L = useL();
  const { toast } = useToast();
  const on = !disabled && fav.has(productId);
  const dim = size === "md" ? "h-11 w-11" : "h-9 w-9";
  return (
    <button
      type="button"
      disabled={disabled}
      aria-pressed={on}
      aria-label={disabled ? L("المفضلة غير متاحة في المعاينة", "Favorites disabled in preview") : on ? L(`إزالة من المفضلة: ${name}`, `Remove from favorites: ${name}`) : L(`أضف إلى المفضلة: ${name}`, `Add to favorites: ${name}`)}
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        fav.toggle(productId);
        toast({ title: on ? L("أزيل من المفضلة", "Removed from favorites") : L("أضيف إلى المفضلة", "Saved to favorites"), description: L("تُحفظ المفضلة على هذا الجهاز فقط.", "Favorites are saved on this device only.") });
      }}
      className={`grid ${dim} place-items-center rounded-full border border-border/70 bg-white/95 shadow-sm transition-colors hover:border-primary/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50 ${on ? "text-primary" : "text-foreground/60 hover:text-primary"}`}
      data-testid={`button-favorite-${productId}`}
    >
      <Heart className={`h-[18px] w-[18px] ${on ? "fill-current" : ""}`} />
    </button>
  );
}
