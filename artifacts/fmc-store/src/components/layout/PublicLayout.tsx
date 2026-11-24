import { ConsentBanner } from "@/components/privacy/ConsentBanner";
import { ReferralPopup } from "@/components/privacy/ReferralPopup";
import { Link, useLocation } from "wouter";
import { useState } from "react";
import {
  ShoppingCart, Home, Store, LayoutGrid, MoreHorizontal, Wrench, Tag, FileText, ClipboardList, Phone, Info, UserRound, Gift, Languages, ChevronDown, ShieldCheck,
} from "lucide-react";
import { useGetCart, getGetCartQueryKey } from "@workspace/api-client-react";
import { getSessionId } from "@/lib/session";
import { useI18n } from "@/lib/i18n";
import { useL, logoSrc } from "@/lib/l";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

function useMoreLinks() {
  const L = useL();
  return [
    { href: "/maintenance", label: L("الصيانة والضمان", "Maintenance & Warranty"), icon: Wrench },
    { href: "/offers", label: L("العروض", "Offers"), icon: Tag },
    { href: "/invoice-request", label: L("طلب فاتورة", "Invoice request"), icon: FileText },
    { href: "/tasks", label: L("المهام", "Tasks"), icon: ClipboardList },
    { href: "/contact", label: L("الدعم الفني والتواصل", "Technical support & contact"), icon: Phone },
    { href: "/about", label: L("من نحن", "About"), icon: Info },
    { href: "/account", label: L("حسابي", "Account"), icon: UserRound },
    { href: "/referrals", label: L("الإحالات", "Referrals"), icon: Gift },
    { href: "/privacy", label: L("الخصوصية", "Privacy"), icon: ShieldCheck },
  ];
}

export function PublicLayout({ children }: { children: React.ReactNode }) {
  const [location] = useLocation();
  const [moreOpen, setMoreOpen] = useState(false);
  const sessionId = getSessionId();
  const { lang, setLang, dir } = useI18n();
  const L = useL();
  const more = useMoreLinks();

  const { data: cart } = useGetCart({ sessionId }, { query: { enabled: !!sessionId, queryKey: getGetCartQueryKey({ sessionId }) } });
  const count = cart?.itemCount || 0;

  const isActive = (href: string) => (href === "/" ? location === "/" : location.startsWith(href));
  const primary = [
    { href: "/", label: L("الرئيسية", "Home"), icon: Home },
    { href: "/shop", label: L("المتجر", "Shop"), icon: Store },
    { href: "/categories", label: L("الفئات", "Categories"), icon: LayoutGrid },
  ];
  const toggleLang = () => setLang(lang === "ar" ? "en" : "ar");
  const moreActive = more.some((m) => isActive(m.href));

  return (
    <div className="min-h-[100dvh] flex flex-col bg-background">
      <header className="sticky top-0 z-50 w-full border-b border-border/70 bg-background/90 backdrop-blur-md">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 h-16 md:h-20 flex items-center justify-between gap-4">
          <Link href="/" className="flex items-center shrink-0" data-testid="link-logo">
            <img src={logoSrc} alt={L("شركة مستقبل الطب التجارية", "Future Med Company")} className="h-10 md:h-14 w-auto" />
          </Link>

          <nav className="hidden md:flex items-center gap-1" aria-label={L("التنقل الرئيسي", "Main navigation")}>
            {primary.map((l) => (
              <Link
                key={l.href}
                href={l.href}
                data-testid={`link-nav-${l.href.replace("/", "") || "home"}`}
                className={`rounded-full px-4 py-2 text-sm font-medium transition-colors ${isActive(l.href) ? "bg-secondary text-primary" : "text-muted-foreground hover:text-foreground"}`}
              >
                {l.label}
              </Link>
            ))}
            <Link href="/maintenance" className={`rounded-full px-4 py-2 text-sm font-medium transition-colors ${isActive("/maintenance") ? "bg-secondary text-primary" : "text-muted-foreground hover:text-foreground"}`} data-testid="link-nav-maintenance">
              {L("الصيانة", "Maintenance")}
            </Link>
            <DropdownMenu>
              <DropdownMenuTrigger
                className={`inline-flex items-center gap-1 rounded-full px-4 py-2 text-sm font-medium outline-none ${moreActive ? "bg-secondary text-primary" : "text-muted-foreground hover:text-foreground"}`}
                data-testid="button-nav-more"
              >
                {L("المزيد", "More")} <ChevronDown className="h-4 w-4" />
              </DropdownMenuTrigger>
              <DropdownMenuContent align={dir === "rtl" ? "start" : "end"} className="w-56 rounded-xl p-1.5">
                {more.map((m) => (
                  <DropdownMenuItem key={m.href} asChild className="rounded-lg py-2">
                    <Link href={m.href} data-testid={`link-more-${m.href.slice(1)}`} className="flex items-center gap-3 cursor-pointer">
                      <m.icon className="h-4 w-4 text-primary" />{m.label}
                    </Link>
                  </DropdownMenuItem>
                ))}
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={toggleLang} className="rounded-lg py-2 gap-3 cursor-pointer" data-testid="button-more-language">
                  <Languages className="h-4 w-4 text-primary" />{lang === "ar" ? "English" : "العربية"}
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </nav>

          <div className="flex items-center gap-1.5">
            <button onClick={toggleLang} className="hidden sm:inline-flex h-10 items-center rounded-full border px-3 text-sm font-medium text-primary hover:bg-secondary" data-testid="button-lang-toggle" aria-label={L("تغيير اللغة", "Change language")}>
              {lang === "ar" ? "EN" : "ع"}
            </button>
            <Link href="/cart" className="relative grid h-10 w-10 place-items-center rounded-full border text-primary hover:bg-secondary" data-testid="link-cart" aria-label={L("السلة", "Cart")}>
              <ShoppingCart className="h-5 w-5" />
              {count > 0 && (
                <span className="absolute -top-1 -end-1 grid h-5 min-w-5 place-items-center rounded-full bg-primary px-1 text-[10px] font-bold text-primary-foreground" data-testid="text-cart-count">{count}</span>
              )}
            </Link>
          </div>
        </div>
      </header>

      <main className="flex-1 pb-safe-nav">{children}</main>

      <footer className="hidden md:block border-t bg-secondary/60">
        <div className="mx-auto max-w-7xl px-6 py-12 grid grid-cols-12 gap-8">
          <div className="col-span-5 space-y-4">
            <img src={logoSrc} alt="Future Med Company" className="h-14 w-auto" />
            <p className="text-sm text-muted-foreground max-w-sm leading-relaxed">
              {L("مورّد متخصص لقطع غيار ومستهلكات أجهزة الليزر الطبية للعيادات ومراكز التجميل في المملكة العربية السعودية.", "Specialist supplier of medical laser parts and consumables for clinics and aesthetic centres in Saudi Arabia.")}
            </p>
          </div>
          <div className="col-span-3">
            <p className="fm-eyebrow text-muted-foreground mb-4">{L("المتجر", "Store")}</p>
            <ul className="space-y-2 text-sm">
              <li><Link href="/shop" className="hover:text-primary">{L("كل المنتجات", "All products")}</Link></li>
              <li><Link href="/categories" className="hover:text-primary">{L("الفئات", "Categories")}</Link></li>
              <li><Link href="/offers" className="hover:text-primary">{L("العروض", "Offers")}</Link></li>
              <li><Link href="/quote" className="hover:text-primary">{L("طلب تسعيرة", "Request a quote")}</Link></li>
            </ul>
          </div>
          <div className="col-span-4">
            <p className="fm-eyebrow text-muted-foreground mb-4">{L("الخدمات", "Services")}</p>
            <ul className="space-y-2 text-sm">
              <li><Link href="/maintenance" className="hover:text-primary">{L("طلب صيانة", "Maintenance request")}</Link></li>
              <li><Link href="/invoice-request" className="hover:text-primary">{L("طلب فاتورة", "Invoice request")}</Link></li>
              <li><Link href="/contact" className="hover:text-primary">{L("الدعم الفني والتواصل", "Technical support & contact")}</Link></li>
              <li><Link href="/about" className="hover:text-primary">{L("من نحن", "About")}</Link></li>
            </ul>
          </div>
        </div>
        <div className="border-t border-border/60 py-5 text-center text-xs text-muted-foreground">
          © {new Date().getFullYear()} {L("شركة مستقبل الطب التجارية", "Future Med Company")}
        </div>
      </footer>

      {/* Mobile bottom navigation */}
      <nav
        className="md:hidden fixed bottom-0 inset-x-0 z-50 border-t bg-background/95 backdrop-blur-md"
        style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
        aria-label={L("تنقل الجوال", "Mobile navigation")}
      >
        <div className="grid grid-cols-5 h-16">
          {[...primary, { href: "/cart", label: L("السلة", "Cart"), icon: ShoppingCart }].map((l) => {
            const active = isActive(l.href);
            return (
              <Link key={l.href} href={l.href} data-testid={`tab-${l.href.replace("/", "") || "home"}`} className={`relative flex flex-col items-center justify-center gap-1 text-[11px] font-medium ${active ? "text-primary" : "text-muted-foreground"}`}>
                <span className={`relative grid h-7 w-12 place-items-center rounded-full transition-colors ${active ? "bg-secondary" : ""}`}>
                  <l.icon className="h-5 w-5" />
                  {l.href === "/cart" && count > 0 && (
                    <span className="absolute -top-1 end-1 grid h-4 min-w-4 place-items-center rounded-full bg-primary px-1 text-[9px] font-bold text-primary-foreground">{count}</span>
                  )}
                </span>
                {l.label}
              </Link>
            );
          })}
          <button onClick={() => setMoreOpen(true)} data-testid="tab-more" className={`flex flex-col items-center justify-center gap-1 text-[11px] font-medium ${moreActive ? "text-primary" : "text-muted-foreground"}`}>
            <span className={`grid h-7 w-12 place-items-center rounded-full ${moreActive ? "bg-secondary" : ""}`}><MoreHorizontal className="h-5 w-5" /></span>
            {L("المزيد", "More")}
          </button>
        </div>
      </nav>

      <Sheet open={moreOpen} onOpenChange={setMoreOpen}>
        <SheetContent side="bottom" className="rounded-t-3xl px-4 pb-8 max-h-[85dvh] overflow-y-auto">
          <SheetHeader className="text-start">
            <SheetTitle className="font-display">{L("المزيد", "More")}</SheetTitle>
          </SheetHeader>
          <div className="mt-4 grid grid-cols-2 gap-2">
            {more.map((m) => (
              <Link key={m.href} href={m.href} onClick={() => setMoreOpen(false)} data-testid={`link-sheet-${m.href.slice(1)}`} className={`flex items-center gap-3 rounded-xl border p-3 text-sm font-medium ${isActive(m.href) ? "border-primary/40 bg-secondary text-primary" : "hover:bg-secondary/60"}`}>
                <m.icon className="h-4 w-4 text-primary shrink-0" />{m.label}
              </Link>
            ))}
            <button onClick={() => { toggleLang(); setMoreOpen(false); }} data-testid="button-sheet-language" className="col-span-2 flex items-center justify-center gap-2 rounded-xl bg-primary p-3 text-sm font-semibold text-primary-foreground">
              <Languages className="h-4 w-4" />{lang === "ar" ? "Switch to English" : "التبديل إلى العربية"}
            </button>
          </div>
        </SheetContent>
      </Sheet>
      <ConsentBanner />
      <ReferralPopup />
    </div>
  );
}
