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
  MonitorSmartphone
} from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTrigger } from "@/components/ui/sheet";
import { useI18n } from "@/lib/i18n";
import { logoSrc } from "@/lib/l";
import { useAdminAuth } from "@/components/admin/AdminGate";

export function AdminLayout({ children }: { children: React.ReactNode }) {
  const [location] = useLocation();
  const { t, lang } = useI18n();
  const auth = useAdminAuth();

  const navItems = [
    { href: "/admin", label: t('admin.dashboard'), icon: LayoutDashboard },
    { href: "/admin/products", label: t('admin.products'), icon: Package },
    { href: "/admin/store-preview", label: lang === "ar" ? "معاينة تصميم المتجر" : "Store design preview", icon: MonitorSmartphone },
    { href: "/admin/orders", label: t('admin.orders'), icon: ShoppingCart },
    { href: "/admin/offers", label: t('admin.offers'), icon: Tags },
    { href: "/admin/tasks", label: t('admin.tasks'), icon: ClipboardList },
    { href: "/admin/quotes", label: t('admin.quotes'), icon: FileText },
    { href: "/admin/invoices", label: lang === "ar" ? "الفواتير" : "Invoices", icon: Receipt },
    { href: "/admin/inventory", label: lang === "ar" ? "المخزون" : "Inventory", icon: Boxes },
    { href: "/admin/warranty", label: lang === "ar" ? "الضمان" : "Warranty", icon: ShieldCheck },
    { href: "/admin/maintenance", label: lang === "ar" ? "طلبات الصيانة" : "Maintenance", icon: Wrench },
    { href: "/admin/audit", label: lang === "ar" ? "سجل التدقيق" : "Audit log", icon: ScrollText },
    { href: "/admin/catalog-review", label: lang === "ar" ? "مراجعة الكتالوج" : "Catalog review", icon: Package },
    { href: "/admin/compatibility", label: lang === "ar" ? "التوافق" : "Compatibility", icon: Package },
    { href: "/admin/customers", label: lang === "ar" ? "العملاء" : "Customers", icon: FileText },
    { href: "/admin/promotions", label: lang === "ar" ? "القسائم والحملات" : "Promotions", icon: Tags },
    { href: "/admin/referrals", label: lang === "ar" ? "الإحالات والمحفظة" : "Referrals & wallet", icon: Tags },
    { href: "/admin/analytics", label: lang === "ar" ? "التحليلات" : "Analytics", icon: LayoutDashboard },
    { href: "/admin/erp", label: lang === "ar" ? "ربط ERP" : "ERP link", icon: PlugZap },
  ];

  const SidebarContent = () => (
    <div className="flex h-full flex-col gap-4">
      <div className="flex h-16 items-center border-b px-6">
        <Link href="/" className="flex items-center gap-3">
          <img src={logoSrc} alt="FMC Logo" className="h-8 w-auto" />
          <span className="font-semibold text-lg">FMC Admin</span>
        </Link>
      </div>
      <div className="flex-1 overflow-auto py-2">
        <nav className="grid items-start px-4 text-sm font-medium gap-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = location === item.href || (item.href !== "/admin" && location.startsWith(item.href));
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex items-center gap-3 rounded-lg px-3 py-2 transition-all hover:text-primary ${
                  isActive ? "bg-muted text-primary" : "text-muted-foreground"
                }`}
              >
                <Icon className="h-4 w-4" />
                {item.label}
              </Link>
            );
          })}
        </nav>
      </div>
      <div className="mt-auto p-4 border-t flex flex-col gap-2">
        {auth && (
          <Button variant="secondary" className="w-full justify-start gap-2" size="sm" onClick={() => void auth.logout()} disabled={auth.loggingOut} data-testid="button-admin-logout">
            <Lock className="h-4 w-4" />
            {lang === "ar" ? "تسجيل الخروج" : "Sign out"}
          </Button>
        )}
        <Link href="/">
          <Button variant="outline" className="w-full justify-start gap-2" size="sm">
            <LogOut className="h-4 w-4" />
            {t('admin.exit')}
          </Button>
        </Link>
      </div>
    </div>
  );

  return (
    <div className="grid min-h-screen w-full grid-cols-[minmax(0,1fr)] md:grid-cols-[220px_minmax(0,1fr)] lg:grid-cols-[280px_minmax(0,1fr)]">
      <div className="hidden border-e bg-muted/40 md:block">
        <SidebarContent />
      </div>
      <div className="flex min-w-0 flex-col">
        <header className="flex h-14 items-center gap-4 border-b bg-muted/40 px-4 lg:h-[60px] lg:px-6">
          <Sheet>
            <SheetTrigger asChild>
              <Button
                variant="outline"
                size="icon"
                className="shrink-0 md:hidden"
              >
                <Menu className="h-5 w-5" />
                <span className="sr-only">Toggle navigation menu</span>
              </Button>
            </SheetTrigger>
            <SheetContent side="left" className="flex flex-col p-0 w-72">
              <SidebarContent />
            </SheetContent>
          </Sheet>
          <div className="flex w-full flex-1 justify-end">
            <Link href="/admin/store-preview" className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground" data-testid="link-open-draft-storefront">
              <MonitorSmartphone className="h-4 w-4" />{lang === "ar" ? "معاينة المتجر والمسودات" : "Preview storefront & drafts"}
            </Link>
          </div>
        </header>
        <main className="flex min-w-0 flex-1 flex-col gap-4 p-4 lg:gap-6 lg:p-8 bg-background">
          {children}
        </main>
      </div>
    </div>
  );
}