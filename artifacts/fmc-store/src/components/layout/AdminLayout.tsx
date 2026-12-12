import { Link, useLocation } from "wouter";
import { 
  LayoutDashboard, 
  Package, 
  ShoppingCart, 
  FileText,
  LogOut,
  Menu,
  Tags,
  ClipboardList,
  Lock,
  Wrench,
  ScrollText,
  PlugZap,
  Receipt,
  Boxes,
  ShieldCheck,
  MonitorSmartphone,
  LineChart,
  Users,
  ListChecks,
  Link2,
  TicketPercent,
  Gift,
} from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTrigger } from "@/components/ui/sheet";
import { useI18n } from "@/lib/i18n";
import { logoSrc } from "@/lib/l";
import { useAdminAuth } from "@/components/admin/AdminGate";

type NavItem = { href: string; label: string; icon: typeof LayoutDashboard };

export function AdminLayout({ children }: { children: React.ReactNode }) {
  const [location] = useLocation();
  const { t, lang, dir } = useI18n();
  const auth = useAdminAuth();
  const [open, setOpen] = useState(false);
  const A = (ar: string, en: string) => (lang === "ar" ? ar : en);

  // Same pages as before, grouped by job so the owner finds things faster.
  const groups: { title: string; items: NavItem[] }[] = [
    { title: A("نظرة عامة", "Overview"), items: [
      { href: "/admin", label: t('admin.dashboard'), icon: LayoutDashboard },
      { href: "/admin/analytics", label: A("التحليلات", "Analytics"), icon: LineChart },
    ] },
    { title: A("المبيعات", "Sales"), items: [
      { href: "/admin/orders", label: t('admin.orders'), icon: ShoppingCart },
      { href: "/admin/quotes", label: t('admin.quotes'), icon: FileText },
      { href: "/admin/invoices", label: A("الفواتير", "Invoices"), icon: Receipt },
      { href: "/admin/customers", label: A("العملاء", "Customers"), icon: Users },
    ] },
    { title: A("الكتالوج", "Catalogue"), items: [
      { href: "/admin/products", label: t('admin.products'), icon: Package },
      { href: "/admin/catalog-review", label: A("مراجعة الكتالوج", "Catalog review"), icon: ListChecks },
      { href: "/admin/compatibility", label: A("التوافق", "Compatibility"), icon: Link2 },
      { href: "/admin/inventory", label: A("المخزون", "Inventory"), icon: Boxes },
      { href: "/admin/store-preview", label: A("معاينة تصميم المتجر", "Store design preview"), icon: MonitorSmartphone },
    ] },
    { title: A("التسويق", "Marketing"), items: [
      { href: "/admin/offers", label: t('admin.offers'), icon: Tags },
      { href: "/admin/promotions", label: A("القسائم والحملات", "Promotions"), icon: TicketPercent },
      { href: "/admin/referrals", label: A("الإحالات والمحفظة", "Referrals & wallet"), icon: Gift },
    ] },
    { title: A("التشغيل", "Operations"), items: [
      { href: "/admin/maintenance", label: A("طلبات الصيانة", "Maintenance"), icon: Wrench },
      { href: "/admin/warranty", label: A("الضمان", "Warranty"), icon: ShieldCheck },
      { href: "/admin/tasks", label: t('admin.tasks'), icon: ClipboardList },
      { href: "/admin/audit", label: A("سجل التدقيق", "Audit log"), icon: ScrollText },
      { href: "/admin/erp", label: A("ربط ERP", "ERP link"), icon: PlugZap },
    ] },
  ];
  const isActive = (href: string) => location === href || (href !== "/admin" && location.startsWith(href));
  const current = groups.flatMap((g) => g.items).find((i) => isActive(i.href));

  const SidebarContent = () => (
    <div className="flex h-full flex-col bg-[hsl(var(--brand-deep))] text-white">
      <div className="flex h-16 items-center gap-3 border-b border-white/10 px-5">
        <span className="grid h-9 w-9 place-items-center rounded-xl bg-white p-1"><img src={logoSrc} alt="" className="h-full w-full object-contain" /></span>
        <span className="min-w-0">
          <span className="block font-display text-[15px] font-semibold leading-tight">FMC Admin</span>
          <span className="block text-[11px] text-white/50">{A("لوحة إدارة المتجر", "Store control panel")}</span>
        </span>
      </div>
      <div className="flex-1 overflow-auto px-3 py-4">
        <nav className="space-y-5 text-[13.5px]" aria-label={A("أقسام الإدارة", "Admin sections")}>
          {groups.map((g) => (
            <div key={g.title}>
              <p className="px-3 pb-1.5 text-[11px] font-semibold uppercase tracking-wide text-white/40">{g.title}</p>
              <ul className="space-y-0.5">
                {g.items.map((item) => {
                  const Icon = item.icon; const on = isActive(item.href);
                  return (
                    <li key={item.href}>
                      <Link href={item.href} onClick={() => setOpen(false)} aria-current={on ? "page" : undefined}
                        className={`flex items-center gap-3 rounded-lg px-3 py-2 font-medium transition-colors ${on ? "bg-white text-[hsl(var(--brand-deep))] shadow-sm" : "text-white/70 hover:bg-white/[.07] hover:text-white"}`}>
                        <Icon className={`h-4 w-4 shrink-0 ${on ? "text-primary" : ""}`} />
                        <span className="truncate">{item.label}</span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </nav>
      </div>
      <div className="mt-auto flex flex-col gap-1.5 border-t border-white/10 p-3">
        {auth && (
          <button type="button" className="flex h-9 items-center gap-2 rounded-lg px-3 text-[13px] font-medium text-white/75 hover:bg-white/[.07] hover:text-white disabled:opacity-50" onClick={() => void auth.logout()} disabled={auth.loggingOut} data-testid="button-admin-logout">
            <Lock className="h-4 w-4" />{A("تسجيل الخروج", "Sign out")}
          </button>
        )}
        <Link href="/" className="flex h-9 items-center gap-2 rounded-lg px-3 text-[13px] font-medium text-white/75 hover:bg-white/[.07] hover:text-white">
          <LogOut className="h-4 w-4 rtl:-scale-x-100" />{t('admin.exit')}
        </Link>
      </div>
    </div>
  );

  return (
    <div className="grid min-h-screen w-full grid-cols-[minmax(0,1fr)] md:grid-cols-[232px_minmax(0,1fr)] lg:grid-cols-[264px_minmax(0,1fr)]">
      <aside className="sticky top-0 hidden h-screen md:block">
        <SidebarContent />
      </aside>
      <div className="flex min-w-0 flex-col">
        <header className="sticky top-0 z-30 flex h-14 items-center gap-3 border-b bg-white/90 px-4 backdrop-blur lg:h-[60px] lg:px-8">
          <Sheet open={open} onOpenChange={setOpen}>
            <SheetTrigger asChild>
              <Button variant="outline" size="icon" className="shrink-0 md:hidden">
                <Menu className="h-5 w-5" />
                <span className="sr-only">{A("القائمة", "Toggle navigation menu")}</span>
              </Button>
            </SheetTrigger>
            <SheetContent side={dir === "rtl" ? "right" : "left"} className="flex w-72 flex-col border-0 p-0">
              <SidebarContent />
            </SheetContent>
          </Sheet>
          <p className="min-w-0 truncate text-sm text-muted-foreground">
            <span className="hidden sm:inline">FMC Admin</span>
            {current && <><span className="mx-2 hidden text-border sm:inline">/</span><span className="font-semibold text-foreground">{current.label}</span></>}
          </p>
          <div className="flex flex-1 justify-end">
            <Link href="/admin/store-preview" className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-primary px-3.5 text-sm font-semibold text-primary-foreground sm:px-4" data-testid="link-open-draft-storefront">
              <MonitorSmartphone className="h-4 w-4" /><span className="hidden sm:inline">{A("معاينة المتجر والمسودات", "Preview storefront & drafts")}</span>
            </Link>
          </div>
        </header>
        <main className="flex min-w-0 flex-1 flex-col gap-4 bg-[hsl(var(--background))] p-4 lg:gap-6 lg:p-8">
          {children}
        </main>
      </div>
    </div>
  );
}
