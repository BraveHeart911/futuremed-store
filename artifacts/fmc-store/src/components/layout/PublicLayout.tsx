import { ConsentBanner } from "@/components/privacy/ConsentBanner";
import { ReferralPopup } from "@/components/privacy/ReferralPopup";
import { Link, useLocation } from "wouter";
import { useState } from "react";
import {
  ShoppingCart, Home, Store, LayoutGrid, Heart, Menu, Search, X, Wrench, Tag, FileText, ClipboardList, Phone, Info,
  UserRound, Gift, Languages, ChevronDown, ShieldCheck, Calculator,
} from "lucide-react";
import { useGetCart, getGetCartQueryKey } from "@workspace/api-client-react";
import { getSessionId } from "@/lib/session";
import { useI18n } from "@/lib/i18n";
import { useL } from "@/lib/l";
import { useFavorites } from "@/lib/favorites";
import { BrandLogo } from "@/components/store/BrandLogo";
import { Sheet, SheetContent, SheetTitle, SheetDescription, SheetClose } from "@/components/ui/sheet";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

/** Every public page stays reachable from the menu; nothing is removed from navigation. */
function useMenuLinks() {
  const L = useL();
  return {
    shop: [
      { href: "/", label: L("الرئيسية", "Home"), icon: Home },
      { href: "/shop", label: L("المتجر", "Shop"), icon: Store },
      { href: "/categories", label: L("الفئات", "Categories"), icon: LayoutGrid },
      { href: "/favorites", label: L("المفضلة", "Favorites"), icon: Heart },
      { href: "/offers", label: L("العروض", "Offers"), icon: Tag },
      { href: "/quote", label: L("طلب تسعيرة", "Request a quote"), icon: Calculator },
    ],
    services: [
      { href: "/maintenance", label: L("الصيانة والضمان", "Maintenance & Warranty"), icon: Wrench },
      { href: "/invoice-request", label: L("طلب فاتورة", "Invoice request"), icon: FileText },
      { href: "/tasks", label: L("المهام", "Tasks"), icon: ClipboardList },
      { href: "/contact", label: L("الدعم الفني والتواصل", "Technical support & contact"), icon: Phone },
    ],
    company: [
      { href: "/about", label: L("من نحن", "About"), icon: Info },
      { href: "/account", label: L("حسابي", "Account"), icon: UserRound },
      { href: "/referrals", label: L("الإحالات", "Referrals"), icon: Gift },
      { href: "/privacy", label: L("الخصوصية", "Privacy"), icon: ShieldCheck },
    ],
  };
}

const iconBtn = "relative grid h-11 w-11 shrink-0 place-items-center rounded-full text-foreground/80 transition-colors hover:bg-secondary hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

function CountBadge({ n, testId }: { n: number; testId: string }) {
  if (n <= 0) return null;
  return (
    <span className="absolute top-1 end-0.5 grid h-[18px] min-w-[18px] place-items-center rounded-full bg-primary px-1 text-[10px] font-bold leading-none text-primary-foreground ring-2 ring-background" data-testid={testId}>
      {n > 99 ? "99+" : n}
    </span>
  );
}

export function PublicLayout({ children }: { children: React.ReactNode }) {
  const [location, setLocation] = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [q, setQ] = useState("");
  const sessionId = getSessionId();
  const { lang, setLang, dir } = useI18n();
  const L = useL();
  const links = useMenuLinks();
  const favorites = useFavorites();

  const { data: cart } = useGetCart({ sessionId }, { query: { enabled: !!sessionId, queryKey: getGetCartQueryKey({ sessionId }) } });
  const count = cart?.itemCount || 0;

  const isActive = (href: string) => (href === "/" ? location === "/" : location.startsWith(href));
  const toggleLang = () => setLang(lang === "ar" ? "en" : "ar");
  const desktopPrimary = [
    { href: "/", label: L("الرئيسية", "Home") },
    { href: "/shop", label: L("المتجر", "Shop") },
    { href: "/categories", label: L("الفئات", "Categories") },
    { href: "/offers", label: L("العروض", "Offers") },
    { href: "/maintenance", label: L("الصيانة", "Maintenance") },
  ];
  const desktopMore = [...links.shop.filter((l) => l.href === "/quote"), ...links.services.filter((l) => l.href !== "/maintenance"), ...links.company];
  const moreActive = desktopMore.some((m) => isActive(m.href));
  const tabs = [
    { href: "/", label: L("الرئيسية", "Home"), icon: Home, testId: "tab-home" },
    { href: "/shop", label: L("المتجر", "Shop"), icon: Store, testId: "tab-shop" },
    { href: "/categories", label: L("الفئات", "Categories"), icon: LayoutGrid, testId: "tab-categories" },
    { href: "/favorites", label: L("المفضلة", "Favorites"), icon: Heart, testId: "tab-favorites", badge: favorites.count },
    { href: "/cart", label: L("السلة", "Cart"), icon: ShoppingCart, testId: "tab-cart", badge: count },
  ];

  const submitSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const term = q.trim();
    setSearchOpen(false);
    setLocation(term ? `/shop?search=${encodeURIComponent(term)}` : "/shop");
  };

  const MenuGroup = ({ title, items }: { title: string; items: { href: string; label: string; icon: typeof Home }[] }) => (
    <div>
      <p className="px-3 pb-1.5 text-xs font-semibold text-muted-foreground">{title}</p>
      <ul className="space-y-0.5">
        {items.map((m) => (
          <li key={m.href}>
            <Link href={m.href} onClick={() => setMenuOpen(false)} data-testid={`link-menu-${m.href.slice(1) || "home"}`}
              aria-current={isActive(m.href) ? "page" : undefined}
              className={`flex min-h-11 items-center gap-3 rounded-xl px-3 text-[15px] font-medium transition-colors ${isActive(m.href) ? "bg-secondary text-primary" : "hover:bg-secondary/70"}`}>
              <m.icon className="h-[18px] w-[18px] shrink-0 text-primary" />{m.label}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );

  return (
    <div className="min-h-[100dvh] flex flex-col bg-background">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:start-2 focus:z-[60] focus:rounded-full focus:bg-primary focus:px-4 focus:py-2 focus:text-primary-foreground">
        {L("تخطَّ إلى المحتوى", "Skip to content")}
      </a>
      <header className="sticky top-0 z-50 w-full border-b border-border/70 bg-white/95 backdrop-blur-md" style={{ paddingTop: "env(safe-area-inset-top)" }}>
        <div className="mx-auto flex h-16 max-w-7xl items-center gap-1 px-2 sm:px-4 md:h-[76px] md:gap-4 md:px-6">
          <button onClick={() => setMenuOpen(true)} className={`${iconBtn} lg:hidden`} aria-label={L("القائمة", "Menu")} aria-haspopup="dialog" aria-expanded={menuOpen} data-testid="button-menu">
            <Menu className="h-[22px] w-[22px]" />
          </button>

          <Link href="/" className="flex min-w-0 flex-1 items-center justify-center lg:flex-none lg:justify-start" data-testid="link-logo" aria-label={L("شركة مستقبل الطب التجارية — الرئيسية", "Future Med Company — Home")}>
            <BrandLogo className="max-w-full" />
          </Link>

          <nav className="hidden lg:flex flex-1 items-center justify-center gap-0.5" aria-label={L("التنقل الرئيسي", "Main navigation")}>
            {desktopPrimary.map((l) => (
              <Link key={l.href} href={l.href} aria-current={isActive(l.href) ? "page" : undefined}
                data-testid={`link-nav-${l.href.replace("/", "") || "home"}`}
                className={`rounded-full px-3.5 py-2 text-[15px] font-medium transition-colors xl:px-4 ${isActive(l.href) ? "bg-secondary text-primary" : "text-foreground/70 hover:text-primary"}`}>
                {l.label}
              </Link>
            ))}
            <DropdownMenu>
              <DropdownMenuTrigger
                className={`inline-flex items-center gap-1 rounded-full px-3.5 py-2 text-[15px] font-medium outline-none focus-visible:ring-2 focus-visible:ring-ring ${moreActive ? "bg-secondary text-primary" : "text-foreground/70 hover:text-primary"}`}
                data-testid="button-nav-more">
                {L("المزيد", "More")} <ChevronDown className="h-4 w-4" />
              </DropdownMenuTrigger>
              <DropdownMenuContent align={dir === "rtl" ? "start" : "end"} className="w-60 rounded-xl p-1.5">
                {desktopMore.map((m) => (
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

          <div className="flex shrink-0 items-center">
            <button onClick={() => setSearchOpen(true)} className={iconBtn} aria-label={L("بحث", "Search")} aria-haspopup="dialog" data-testid="button-search">
              <Search className="h-[21px] w-[21px]" />
            </button>
            <Link href="/favorites" className={iconBtn} aria-label={L(`المفضلة (${favorites.count})`, `Favorites (${favorites.count})`)} data-testid="link-favorites">
              <Heart className="h-[21px] w-[21px]" />
              <CountBadge n={favorites.count} testId="text-favorites-count" />
            </Link>
            <Link href="/cart" className={iconBtn} aria-label={L(`السلة (${count})`, `Cart (${count})`)} data-testid="link-cart">
              <ShoppingCart className="h-[21px] w-[21px]" />
              <CountBadge n={count} testId="text-cart-count" />
            </Link>
            <button onClick={toggleLang} className="ms-1 hidden h-10 items-center rounded-full border px-3 text-sm font-semibold text-primary hover:bg-secondary lg:inline-flex" data-testid="button-lang-toggle" aria-label={L("التبديل إلى الإنجليزية", "Switch to Arabic")}>
              {lang === "ar" ? "EN" : "ع"}
            </button>
          </div>
        </div>
      </header>

      <main id="main" className="flex-1 pb-safe-nav">{children}</main>

      <footer className="hidden md:block border-t bg-white">
        <div className="mx-auto max-w-7xl px-6 py-12 grid grid-cols-12 gap-8">
          <div className="col-span-4 space-y-4">
            <BrandLogo variant="full" className="h-12" />
            <p className="text-sm text-muted-foreground max-w-sm leading-relaxed">
              {L("مورّد متخصص لقطع غيار ومستهلكات أجهزة الليزر الطبية للعيادات ومراكز التجميل في المملكة العربية السعودية.", "Specialist supplier of medical laser parts and consumables for clinics and aesthetic centres in Saudi Arabia.")}
            </p>
          </div>
          <div className="col-span-8 grid grid-cols-3 gap-8">
            {[
              { t: L("المتجر", "Store"), items: links.shop.filter((l) => l.href !== "/") },
              { t: L("الخدمات", "Services"), items: links.services },
              { t: L("الشركة", "Company"), items: links.company },
            ].map((g) => (
              <div key={g.t}>
                <p className="mb-4 text-sm font-semibold">{g.t}</p>
                <ul className="space-y-2.5 text-sm text-muted-foreground">
                  {g.items.map((i) => <li key={i.href}><Link href={i.href} className="hover:text-primary">{i.label}</Link></li>)}
                </ul>
              </div>
            ))}
          </div>
        </div>
        <div className="border-t border-border/60 py-5 text-center text-xs text-muted-foreground">
          © {new Date().getFullYear()} {L("شركة مستقبل الطب التجارية", "Future Med Company")}
        </div>
      </footer>

      {/* Mobile and tablet bottom navigation */}
      <nav className="md:hidden fixed bottom-0 inset-x-0 z-50 border-t bg-white/95 backdrop-blur-md" style={{ paddingBottom: "env(safe-area-inset-bottom)" }} aria-label={L("تنقل الجوال", "Mobile navigation")}>
        <ul className="grid h-16 grid-cols-5">
          {tabs.map((l) => {
            const active = isActive(l.href);
            return (
              <li key={l.href} className="contents">
                <Link href={l.href} data-testid={l.testId} aria-current={active ? "page" : undefined}
                  className={`relative flex min-w-0 flex-col items-center justify-center gap-0.5 text-[11px] font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring ${active ? "text-primary" : "text-muted-foreground"}`}>
                  {active && <span className="absolute top-0 h-0.5 w-8 rounded-full bg-primary" aria-hidden="true" />}
                  <span className="relative grid h-7 w-10 place-items-center">
                    <l.icon className={`h-[21px] w-[21px] ${active ? "stroke-[2.2]" : ""}`} />
                    {!!l.badge && l.badge > 0 && (
                      <span className="absolute -top-1 end-0 grid h-4 min-w-4 place-items-center rounded-full bg-primary px-1 text-[9px] font-bold text-primary-foreground ring-2 ring-white">{l.badge > 99 ? "99+" : l.badge}</span>
                    )}
                  </span>
                  <span className="max-w-full truncate px-0.5">{l.label}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>

      {/* Menu sheet: opens from the start edge; custom header row so title and close never overlap in RTL. */}
      <Sheet open={menuOpen} onOpenChange={setMenuOpen}>
        <SheetContent side={dir === "rtl" ? "right" : "left"} hideClose className="flex w-[86vw] max-w-sm flex-col gap-0 p-0">
          <div className="flex items-center justify-between gap-3 border-b px-4 py-3">
            <SheetTitle className="font-display text-lg">{L("القائمة", "Menu")}</SheetTitle>
            <SheetDescription className="sr-only">{L("كل صفحات المتجر والخدمات", "All store and service pages")}</SheetDescription>
            <SheetClose className={iconBtn} aria-label={L("إغلاق القائمة", "Close menu")} data-testid="button-menu-close">
              <X className="h-5 w-5" />
            </SheetClose>
          </div>
          <div className="flex-1 space-y-5 overflow-y-auto overscroll-contain px-2 py-4" style={{ paddingBottom: "calc(1rem + env(safe-area-inset-bottom))" }}>
            <MenuGroup title={L("المتجر", "Store")} items={links.shop} />
            <MenuGroup title={L("الخدمات", "Services")} items={links.services} />
            <MenuGroup title={L("الشركة", "Company")} items={links.company} />
            <div className="px-2">
              <button onClick={() => { toggleLang(); setMenuOpen(false); }} data-testid="button-menu-language"
                className="flex h-12 w-full items-center justify-center gap-2 rounded-xl border text-sm font-semibold text-primary hover:bg-secondary">
                <Languages className="h-4 w-4" />{lang === "ar" ? "English" : "العربية"}
              </button>
            </div>
          </div>
        </SheetContent>
      </Sheet>

      {/* Search sheet */}
      <Sheet open={searchOpen} onOpenChange={setSearchOpen}>
        <SheetContent side="top" hideClose className="p-0">
          <form onSubmit={submitSearch} role="search" className="mx-auto flex max-w-3xl items-center gap-2 px-3 py-3" style={{ paddingTop: "calc(0.75rem + env(safe-area-inset-top))" }}>
            <SheetTitle className="sr-only">{L("بحث في المتجر", "Search the store")}</SheetTitle>
            <SheetDescription className="sr-only">{L("اكتب اسم المنتج أو رقم القطعة", "Type a product name or part number")}</SheetDescription>
            <label className="relative flex-1">
              <span className="sr-only">{L("بحث", "Search")}</span>
              <Search className="pointer-events-none absolute start-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <input autoFocus type="search" value={q} onChange={(e) => setQ(e.target.value)} enterKeyHint="search" data-testid="input-header-search"
                placeholder={L("ابحث عن منتج أو رقم القطعة…", "Search products or part numbers…")}
                className="h-12 w-full rounded-full border bg-secondary/50 pe-4 ps-10 text-base outline-none focus:border-primary focus:bg-white focus:ring-2 focus:ring-ring/30" />
            </label>
            <SheetClose className={iconBtn} aria-label={L("إغلاق البحث", "Close search")}><X className="h-5 w-5" /></SheetClose>
          </form>
        </SheetContent>
      </Sheet>
      <ConsentBanner />
      <ReferralPopup />
    </div>
  );
}
