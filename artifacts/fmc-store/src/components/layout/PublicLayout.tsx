import { SearchSuggest } from "@/components/store/SearchSuggest";
import { CartDrawer } from "@/components/store/CartDrawer";
import { ConsentBanner } from "@/components/privacy/ConsentBanner";
import { ReferralPopup } from "@/components/privacy/ReferralPopup";
import { Link, useLocation } from "wouter";
import { useEffect, useState } from "react";
import {
  ShoppingCart, Home, Store, LayoutGrid, Heart, Menu, Search, X, Wrench, Tag, FileText, ClipboardList, Phone, Info,
  UserRound, Gift, Languages, ChevronDown, ShieldCheck, Calculator, ArrowUpRight,
} from "lucide-react";
import { useGetCart, getGetCartQueryKey, useListCategories } from "@workspace/api-client-react";
import { useDraftPreview } from "@/lib/draft-preview";
import { getSessionId } from "@/lib/session";
import { useI18n } from "@/lib/i18n";
import { useL } from "@/lib/l";
import { useFavorites } from "@/lib/favorites";
import { BrandLogo } from "@/components/store/BrandLogo";
import { storeTiles } from "@/components/home/CategorySection";
import { Ticks } from "@/components/store/kit";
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

const iconBtn = "relative grid h-11 w-11 shrink-0 place-items-center rounded-full text-foreground/75 transition-colors hover:bg-secondary hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

function CountBadge({ n, testId }: { n: number; testId: string }) {
  if (n <= 0) return null;
  return (
    <span className="fm-num absolute top-1 end-0.5 grid h-[18px] min-w-[18px] place-items-center rounded-full bg-primary px-1 text-[10px] font-semibold leading-none text-primary-foreground ring-2 ring-background" data-testid={testId}>
      {n > 99 ? "99+" : n}
    </span>
  );
}

export function PublicLayout({ children, previewBanner }: { children: React.ReactNode; previewBanner?: React.ReactNode }) {
  const preview=useDraftPreview();
  const [location, setLocation] = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [q, setQ] = useState("");
  const [scrolled, setScrolled] = useState(false);
  const sessionId = getSessionId();
  const { lang, setLang, dir } = useI18n();
  const L = useL();
  const links = useMenuLinks();
  const favorites = useFavorites();
  const categories = useListCategories();
  const tiles = storeTiles(categories.data);

  const { data: cart } = useGetCart({ sessionId }, { query: { enabled: !!sessionId && !preview, queryKey: getGetCartQueryKey({ sessionId }) } });
  const count = cart?.itemCount || 0;

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);
  // While a text field has focus on a phone, the bottom bar steps aside so it can never sit over the field or the
  // on-screen keyboard's submit row.
  const [typing, setTyping] = useState(false);
  useEffect(() => {
    const isField = (el: EventTarget | null) => el instanceof HTMLElement && (el.matches("input:not([type=checkbox]):not([type=radio]):not([type=button]):not([type=submit]), textarea, select") || el.isContentEditable);
    const onIn = (e: FocusEvent) => setTyping(isField(e.target));
    const onOut = () => setTimeout(() => setTyping(isField(document.activeElement)), 0);
    document.addEventListener("focusin", onIn); document.addEventListener("focusout", onOut);
    return () => { document.removeEventListener("focusin", onIn); document.removeEventListener("focusout", onOut); };
  }, []);
  // New page → start at the top (wouter does not restore scroll).
  useEffect(() => { window.scrollTo({ top: 0 }); }, [location]);

  const isActive = (href: string) => (href === "/" ? location === "/" : location.startsWith(href));
  const toggleLang = () => setLang(lang === "ar" ? "en" : "ar");
  const desktopPrimary = [
    { href: "/", label: L("الرئيسية", "Home") },
    { href: "/shop", label: L("المتجر", "Shop") },
    { href: "/categories", label: L("الفئات", "Categories") },
    { href: "/maintenance", label: L("الصيانة", "Maintenance") },
    { href: "/offers", label: L("العروض", "Offers") },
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
      <p className="fm-overline px-3 pb-2 text-muted-foreground">{title}</p>
      <ul className="space-y-0.5">
        {items.map((m) => (
          <li key={m.href}>
            <Link href={m.href} onClick={() => setMenuOpen(false)} data-testid={`link-menu-${m.href.slice(1) || "home"}`}
              aria-current={isActive(m.href) ? "page" : undefined}
              className={`flex min-h-12 items-center gap-3 rounded-xl px-3 text-[15px] font-medium transition-colors ${isActive(m.href) ? "bg-secondary text-primary" : "hover:bg-secondary/70"}`}>
              <m.icon className="h-[18px] w-[18px] shrink-0 text-primary" />{m.label}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );

  const catalogPath = location.startsWith("/shop") || location.startsWith("/products") || location.startsWith("/categories");

  return (
    <div className="flex min-h-[100dvh] flex-col bg-background pb-safe-nav">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:start-2 focus:z-[60] focus:rounded-full focus:bg-primary focus:px-4 focus:py-2 focus:text-primary-foreground">
        {L("تخطَّ إلى المحتوى", "Skip to content")}
      </a>

      <header className={`sticky top-0 z-50 w-full border-b bg-white/95 backdrop-blur-md transition-shadow ${scrolled ? "border-border shadow-[0_6px_24px_-18px_hsl(132_22%_11%/.45)]" : "border-border/60"}`} style={{ paddingTop: "env(safe-area-inset-top)" }}>
        {previewBanner}
        <div className="fm-container flex h-[60px] items-center gap-1 md:h-[72px] md:gap-3">
          <button onClick={() => setMenuOpen(true)} className={`${iconBtn} lg:hidden`} aria-label={L("القائمة", "Menu")} aria-haspopup="dialog" aria-expanded={menuOpen} data-testid="button-menu">
            <Menu className="h-[22px] w-[22px]" />
          </button>

          <Link href="/" className="flex min-w-0 flex-1 items-center justify-start ps-0.5 lg:flex-none" data-testid="link-logo" aria-label={L("شركة مستقبل الطب التجارية — الرئيسية", "Future Med Company — Home")}>
            <BrandLogo className="max-w-full" />
          </Link>

          <nav className="hidden flex-1 items-center justify-center gap-0.5 lg:flex" aria-label={L("التنقل الرئيسي", "Main navigation")}>
            {desktopPrimary.map((l) => (
              <Link key={l.href} href={l.href} aria-current={isActive(l.href) ? "page" : undefined}
                data-testid={`link-nav-${l.href.replace("/", "") || "home"}`}
                className={`relative px-3 py-2 text-[15px] font-medium transition-colors xl:px-3.5 ${isActive(l.href) ? "text-primary" : "text-foreground/70 hover:text-primary"}`}>
                {l.label}
                {isActive(l.href) && <span className="absolute inset-x-3 -bottom-[17px] h-[2px] rounded-full bg-primary xl:inset-x-3.5" aria-hidden="true" />}
              </Link>
            ))}
            <DropdownMenu>
              <DropdownMenuTrigger
                className={`inline-flex items-center gap-1 rounded-md px-3 py-2 text-[15px] font-medium outline-none focus-visible:ring-2 focus-visible:ring-ring ${moreActive ? "text-primary" : "text-foreground/70 hover:text-primary"}`}
                data-testid="button-nav-more">
                {L("المزيد", "More")} <ChevronDown className="h-4 w-4" />
              </DropdownMenuTrigger>
              <DropdownMenuContent align={dir === "rtl" ? "start" : "end"} className="w-64 rounded-xl p-1.5">
                {desktopMore.map((m) => (
                  <DropdownMenuItem key={m.href} asChild className="rounded-lg py-2.5">
                    <Link href={m.href} data-testid={`link-more-${m.href.slice(1)}`} className="flex cursor-pointer items-center gap-3">
                      <m.icon className="h-4 w-4 text-primary" />{m.label}
                    </Link>
                  </DropdownMenuItem>
                ))}
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={toggleLang} className="cursor-pointer gap-3 rounded-lg py-2.5" data-testid="button-more-language">
                  <Languages className="h-4 w-4 text-primary" />{lang === "ar" ? "English" : "العربية"}
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </nav>

          <div className="flex shrink-0 items-center gap-0.5">
            {/* One search control: an icon on phones/tablets, a search field look-alike on desktop. Both open the search sheet. */}
            <button onClick={() => setSearchOpen(true)} aria-label={L("بحث", "Search")} aria-haspopup="dialog" data-testid="button-search"
              className={`${iconBtn} xl:me-1 xl:flex xl:h-11 xl:w-56 xl:justify-start xl:gap-2.5 xl:rounded-[10px] xl:border xl:border-border xl:bg-[hsl(var(--background))] xl:px-3.5 xl:text-sm xl:text-muted-foreground`}>
              <Search className="h-[20px] w-[20px] xl:h-4 xl:w-4" />
              <span className="hidden xl:inline">{L("ابحث عن منتج…", "Search products…")}</span>
            </button>
            <Link href="/favorites" className={`${iconBtn} hidden md:grid`} aria-label={L(`المفضلة (${favorites.count})`, `Favorites (${favorites.count})`)} data-testid="link-favorites">
              <Heart className="h-[20px] w-[20px]" />
              <CountBadge n={favorites.count} testId="text-favorites-count" />
            </Link>
            <Link href="/cart" className={iconBtn} aria-label={L(`السلة (${count})`, `Cart (${count})`)} data-testid="link-cart">
              <ShoppingCart className="h-[20px] w-[20px]" />
              <CountBadge n={count} testId="text-cart-count" />
            </Link>
            <button onClick={toggleLang} className="ms-1 hidden h-10 min-w-10 items-center justify-center rounded-full border border-border px-3 text-sm font-semibold text-primary hover:border-primary/50 lg:inline-flex" data-testid="button-lang-toggle" aria-label={L("التبديل إلى الإنجليزية", "Switch to Arabic")}>
              {lang === "ar" ? "EN" : "ع"}
            </button>
          </div>
        </div>
      </header>

      {/* Desktop category rail: the six storefront categories, one click from any catalogue page. */}
      {catalogPath && tiles.length > 0 && (
        <div className="hidden border-b bg-white lg:block">
          <nav className="fm-container flex h-11 items-center justify-center gap-1 overflow-x-auto hide-scrollbar" aria-label={L("فئات المنتجات", "Product categories")}>
            {tiles.map((t) => (
              <Link key={t.key} href={t.href} className="inline-flex shrink-0 items-center gap-2 rounded-full px-3 py-1.5 text-[13.5px] font-medium text-foreground/70 transition-colors hover:bg-secondary hover:text-primary" data-testid={`link-rail-${t.key}`}>
                {lang === "ar" ? t.nameAr : t.nameEn}
              </Link>
            ))}
          </nav>
        </div>
      )}

      <main id="main" className="flex-1">{children}</main>

      <footer className="fm-dark hidden md:block">
        <Ticks light className="opacity-70" />
        <div className="fm-container grid grid-cols-12 gap-8 py-14">
          <div className="col-span-12 space-y-5 lg:col-span-4">
            <span className="inline-flex rounded-xl bg-white px-4 py-3"><BrandLogo variant="full" className="h-10" /></span>
            <p className="max-w-sm text-sm leading-7 text-white/65">
              {L("مورّد متخصص لمستهلكات وقطع غيار أجهزة الليزر الطبية، وخدمة صيانة للأجهزة المدعومة، للعيادات ومراكز التجميل في المملكة العربية السعودية.",
                "Specialist supplier of medical laser consumables and parts, with maintenance for supported systems, serving clinics and aesthetic centres in Saudi Arabia.")}
            </p>
            <div className="flex flex-wrap gap-2">
              <Link href="/maintenance" className="fm-btn fm-btn-light h-10 min-h-0 text-sm"><Wrench className="h-4 w-4" />{L("طلب صيانة", "Request service")}</Link>
              <Link href="/shop" className="fm-btn fm-btn-ghost-light h-10 min-h-0 text-sm">{L("تسوق الآن", "Shop now")}</Link>
            </div>
          </div>
          <div className="col-span-12 grid grid-cols-4 gap-8 lg:col-span-8">
            <div>
              <p className="fm-overline mb-4 text-[hsl(var(--brand-mint))]">{L("الفئات", "Categories")}</p>
              <ul className="space-y-2.5 text-sm text-white/70">
                {tiles.map((t) => <li key={t.key}><Link href={t.href} className="hover:text-white">{lang === "ar" ? t.nameAr : t.nameEn}</Link></li>)}
              </ul>
            </div>
            {[
              { t: L("المتجر", "Store"), items: links.shop.filter((l) => l.href !== "/") },
              { t: L("الخدمات", "Services"), items: links.services },
              { t: L("الشركة", "Company"), items: links.company },
            ].map((g) => (
              <div key={g.t}>
                <p className="fm-overline mb-4 text-[hsl(var(--brand-mint))]">{g.t}</p>
                <ul className="space-y-2.5 text-sm text-white/70">
                  {g.items.map((i) => <li key={i.href}><Link href={i.href} className="hover:text-white">{i.label}</Link></li>)}
                </ul>
              </div>
            ))}
          </div>
        </div>
        <div className="border-t border-white/10">
          <div className="fm-container flex flex-wrap items-center justify-between gap-3 py-5 text-xs text-white/50">
            <span>© {new Date().getFullYear()} {L("شركة مستقبل الطب التجارية", "Future Med Company")}</span>
            <span className="inline-flex items-center gap-4">
              <span>{L("الأسعار بالريال السعودي، غير شاملة ضريبة القيمة المضافة ما لم يُذكر خلاف ذلك", "Prices in Saudi Riyal, excluding VAT unless stated")}</span>
              <button onClick={toggleLang} className="inline-flex items-center gap-1.5 font-semibold text-white/80 hover:text-white"><Languages className="h-3.5 w-3.5" />{lang === "ar" ? "English" : "العربية"}</button>
            </span>
          </div>
        </div>
      </footer>

      {/* Compact footer for phones (the bottom bar replaces site navigation there). */}
      <footer className="border-t bg-white px-5 pb-6 pt-7 text-center md:hidden">
        <BrandLogo variant="full" className="mx-auto h-9" />
        <p className="mx-auto mt-3 max-w-xs text-xs leading-6 text-muted-foreground">{L("مستهلكات وقطع غيار وصيانة أجهزة الليزر الطبية", "Medical laser consumables, parts and maintenance")}</p>
        <div className="mt-4 flex flex-wrap justify-center gap-x-4 gap-y-2 text-[13px] font-medium text-primary">
          <Link href="/about">{L("من نحن", "About")}</Link>
          <Link href="/contact">{L("تواصل معنا", "Contact")}</Link>
          <Link href="/privacy">{L("الخصوصية", "Privacy")}</Link>
          <button onClick={toggleLang} className="inline-flex items-center gap-1"><Languages className="h-3.5 w-3.5" />{lang === "ar" ? "English" : "العربية"}</button>
        </div>
        <p className="mt-4 text-[11px] text-muted-foreground">© {new Date().getFullYear()} {L("شركة مستقبل الطب التجارية", "Future Med Company")}</p>
      </footer>

      {/* Mobile and small-tablet bottom navigation */}
      <nav className={`fixed inset-x-0 bottom-0 z-50 border-t bg-white/95 backdrop-blur-md transition-transform duration-200 md:hidden ${typing ? "translate-y-full" : ""}`} style={{ paddingBottom: "env(safe-area-inset-bottom)" }} aria-label={L("تنقل الجوال", "Mobile navigation")} data-hidden-while-typing={typing ? "true" : undefined}>
        <ul className="grid h-16 grid-cols-5">
          {tabs.map((l) => {
            const active = isActive(l.href);
            return (
              <li key={l.href} className="contents">
                <Link href={l.href} data-testid={l.testId} aria-current={active ? "page" : undefined}
                  className={`relative flex min-w-0 flex-col items-center justify-center gap-1 text-[11px] font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring ${active ? "text-primary" : "text-muted-foreground"}`}>
                  <span className={`relative grid h-7 w-12 place-items-center rounded-full transition-colors ${active ? "bg-secondary" : ""}`}>
                    <l.icon className={`h-[20px] w-[20px] ${active ? "stroke-[2.2]" : ""}`} />
                    {!!l.badge && l.badge > 0 && (
                      <span className="fm-num absolute -top-1 end-1 grid h-4 min-w-4 place-items-center rounded-full bg-primary px-1 text-[9px] font-semibold text-primary-foreground ring-2 ring-white">{l.badge > 99 ? "99+" : l.badge}</span>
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
        <SheetContent side={dir === "rtl" ? "right" : "left"} hideClose className="flex w-[88vw] max-w-sm flex-col gap-0 p-0">
          <div className="flex items-center justify-between gap-3 border-b px-4 py-3">
            <SheetTitle className="font-display text-lg">{L("القائمة", "Menu")}</SheetTitle>
            <SheetDescription className="sr-only">{L("كل صفحات المتجر والخدمات", "All store and service pages")}</SheetDescription>
            <SheetClose className={iconBtn} aria-label={L("إغلاق القائمة", "Close menu")} data-testid="button-menu-close">
              <X className="h-5 w-5" />
            </SheetClose>
          </div>
          <div className="flex-1 space-y-6 overflow-y-auto overscroll-contain px-2 py-4" style={{ paddingBottom: "calc(1rem + env(safe-area-inset-bottom))" }}>
            {tiles.length > 0 && (
              <div className="px-1">
                <p className="fm-overline px-2 pb-2 text-muted-foreground">{L("تسوّق حسب الفئة", "Shop by category")}</p>
                <div className="grid grid-cols-3 gap-1.5">
                  {tiles.map((t) => (
                    <Link key={t.key} href={t.href} onClick={() => setMenuOpen(false)} className="flex flex-col items-center gap-1 rounded-xl bg-[hsl(var(--plate))] p-1.5 pb-2 text-center text-[11px] font-medium leading-tight hover:ring-1 hover:ring-primary/40">
                      {t.image && <img src={t.image} alt="" className="aspect-[4/3] w-full rounded-lg bg-white object-contain" loading="lazy" />}
                      <span className="line-clamp-2">{lang === "ar" ? t.nameAr : t.nameEn}</span>
                    </Link>
                  ))}
                </div>
              </div>
            )}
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
          <div className="mx-auto max-w-3xl px-3 pb-5" style={{ paddingTop: "calc(0.75rem + env(safe-area-inset-top))" }}>
            <form onSubmit={submitSearch} role="search" className="flex items-center gap-2">
              <SheetTitle className="sr-only">{L("بحث في المتجر", "Search the store")}</SheetTitle>
              <SheetDescription className="sr-only">{L("اكتب اسم المنتج أو رقم القطعة", "Type a product name or part number")}</SheetDescription>
              <label className="relative flex-1">
                <span className="sr-only">{L("بحث", "Search")}</span>
                <Search className="pointer-events-none absolute start-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <input autoFocus type="search" value={q} onChange={(e) => setQ(e.target.value)} enterKeyHint="search" data-testid="input-header-search"
                  placeholder={L("ابحث عن منتج أو رقم القطعة…", "Search products or part numbers…")}
                  className="h-12 w-full rounded-xl border bg-[hsl(var(--background))] pe-4 ps-10 text-base outline-none focus:border-primary focus:bg-white focus:ring-2 focus:ring-ring/25" />
              </label>
              <SheetClose className={iconBtn} aria-label={L("إغلاق البحث", "Close search")}><X className="h-5 w-5" /></SheetClose>
            </form>
            {q.trim().length >= 2 && <SearchSuggest q={q} onPick={() => setSearchOpen(false)} className="mt-3" />}
            {q.trim().length < 2 && tiles.length > 0 && (
              <div className="mt-4">
                <p className="fm-overline mb-2 px-1 text-muted-foreground">{L("تصفح الفئات", "Browse categories")}</p>
                <div className="flex flex-wrap gap-2">
                  {tiles.map((t) => (
                    <SheetClose asChild key={t.key}>
                      <Link href={t.href} className="inline-flex items-center gap-1.5 rounded-full border bg-white px-3 py-1.5 text-sm hover:border-primary/50 hover:text-primary">
                        {lang === "ar" ? t.nameAr : t.nameEn}<ArrowUpRight className="h-3.5 w-3.5 opacity-50 rtl:-scale-x-100" />
                      </Link>
                    </SheetClose>
                  ))}
                </div>
              </div>
            )}
          </div>
        </SheetContent>
      </Sheet>
      <CartDrawer />
      <ConsentBanner />
      <ReferralPopup />
    </div>
  );
}
