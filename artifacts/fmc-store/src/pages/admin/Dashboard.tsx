import { useGetDashboardStats, getGetDashboardStatsQueryKey } from "@workspace/api-client-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formatSAR } from "@/lib/format";
import { ShoppingCart, DollarSign, Package, Clock, FileText } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Cell } from "recharts";
import { Link } from "wouter";
import { useI18n } from "@/lib/i18n";

export default function AdminDashboard() {
  const { lang, t } = useI18n();
  const { data: stats, isLoading } = useGetDashboardStats({
    query: { queryKey: getGetDashboardStatsQueryKey() }
  });

  if (isLoading || !stats) {
    return (
      <div className="space-y-6">
        <h1 className="text-3xl font-bold">{t('admin.dashboard')}</h1>
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-32 w-full rounded-xl" />
          ))}
        </div>
        <div className="grid gap-4 md:grid-cols-2">
          <Skeleton className="h-[400px] w-full rounded-xl" />
          <Skeleton className="h-[400px] w-full rounded-xl" />
        </div>
      </div>
    );
  }

  // "Revenue" from the API sums every order total, unpaid and cancelled included, so it is labelled as order value.
  const statCards = [
    { title: lang === 'ar' ? 'قيمة الطلبات' : "Order value", hint: lang === 'ar' ? 'كل الحالات، تشمل غير المدفوعة' : 'All statuses, unpaid included', value: formatSAR(stats.totalRevenue), icon: DollarSign, tone: "bg-[hsl(var(--brand-deep))] text-[hsl(var(--brand-mint))]" },
    { title: lang === 'ar' ? 'إجمالي الطلبات' : "Total orders", hint: lang === 'ar' ? 'منذ الإطلاق' : 'Since launch', value: stats.totalOrders.toString(), icon: ShoppingCart, tone: "bg-secondary text-primary" },
    { title: lang === 'ar' ? 'طلبات معلقة' : "Pending orders", hint: lang === 'ar' ? 'بانتظار التأكيد' : 'Awaiting confirmation', value: stats.pendingOrders.toString(), icon: Clock, tone: "bg-[hsl(40_80%_93%)] text-[hsl(32_70%_32%)]" },
    { title: lang === 'ar' ? 'إجمالي المنتجات' : "Total products", hint: lang === 'ar' ? 'كل الحالات' : 'All statuses', value: stats.totalProducts.toString(), icon: Package, tone: "bg-secondary text-primary" },
  ];

  const chartColors = ['#5A7759', '#3F5A3F', '#8EB38C', '#B1CDB0', '#344A34'];

  const translatedOrdersByStatus = stats.ordersByStatus.map(s => {
    let trans = s.status;
    if (lang === 'ar') {
      if (s.status === 'pending') trans = 'معلق';
      if (s.status === 'processing') trans = 'قيد التجهيز';
      if (s.status === 'shipped') trans = 'تم الشحن';
      if (s.status === 'delivered') trans = 'تم التوصيل';
      if (s.status === 'cancelled') trans = 'ملغي';
    }
    return { ...s, status: trans };
  });

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div><h1 className="font-display text-2xl font-bold md:text-3xl">{t('admin.dashboard')}</h1><p className="mt-1 text-sm text-muted-foreground">{lang === 'ar' ? 'ملخص المتجر اليوم' : 'Your store at a glance'}</p></div>
        <div className="flex items-center gap-2">
          <Link href="/admin/quotes" className="flex items-center gap-2 px-4 py-2 bg-secondary text-secondary-foreground rounded-md text-sm font-medium hover:bg-secondary/80">
            <FileText className="w-4 h-4" />
            {stats.quoteRequests} {lang === 'ar' ? 'تسعيرات جديدة' : 'New Quotes'}
          </Link>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        {statCards.map((card) => {
          const Icon = card.icon;
          return (
            <Card key={card.title} className="rounded-2xl border-border/70 shadow-none">
              <CardContent className="flex items-start gap-4 p-5">
                <span className={`grid h-11 w-11 shrink-0 place-items-center rounded-xl ${card.tone}`}><Icon className="h-5 w-5" /></span>
                <div className="min-w-0">
                  <p className="text-[13px] font-medium text-muted-foreground">{card.title}</p>
                  <div className="mt-1 font-display text-2xl font-bold tabular-nums" dir="ltr">{card.value}</div>
                  <p className="mt-0.5 text-[11.5px] text-muted-foreground">{card.hint}</p>
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <Card className="col-span-1">
          <CardHeader>
            <CardTitle>{lang === 'ar' ? 'الطلبات حسب الحالة' : 'Orders by Status'}</CardTitle>
          </CardHeader>
          <CardContent className="h-[300px]" dir="ltr">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={translatedOrdersByStatus} margin={{ top: 20, right: 30, left: 0, bottom: 5 }}>
                <XAxis dataKey="status" />
                <YAxis allowDecimals={false} />
                <Tooltip cursor={{ fill: 'rgba(0,0,0,0.05)' }} />
                <Bar dataKey="count" radius={[4, 4, 0, 0]}>
                  {translatedOrdersByStatus.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={chartColors[index % chartColors.length]} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card className="col-span-1">
          <CardHeader>
            <CardTitle>{lang === 'ar' ? 'أحدث الطلبات' : 'Recent Orders'}</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
              {stats.recentOrders.length === 0 ? (
                <div className="text-center py-8 text-muted-foreground">{lang === 'ar' ? 'لا يوجد طلبات حديثة' : 'No recent orders'}</div>
              ) : (
                stats.recentOrders.slice(0, 5).map(order => (
                  <div key={order.id} className="flex items-center justify-between border-b pb-4 last:border-0 last:pb-0">
                    <div>
                      <Link href={`/admin/orders`} className="font-medium font-mono hover:underline block" dir="ltr">
                        {order.orderNumber}
                      </Link>
                      <div className="text-sm text-muted-foreground">{order.customerName}</div>
                    </div>
                    <div className="text-end">
                      <div className="font-bold font-mono" dir="ltr">{formatSAR(order.total)}</div>
                      <div className="text-xs text-muted-foreground capitalize">
                        {lang === 'ar' ? (
                          order.status === 'pending' ? 'معلق' :
                          order.status === 'processing' ? 'قيد التجهيز' :
                          order.status === 'shipped' ? 'تم الشحن' :
                          order.status === 'delivered' ? 'تم التوصيل' :
                          order.status === 'cancelled' ? 'ملغي' : order.status
                        ) : order.status}
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>
            <div className="mt-4 pt-4 border-t text-center">
              <Link href="/admin/orders" className="text-sm text-primary font-medium hover:underline">
                {lang === 'ar' ? 'عرض كل الطلبات' : 'View all orders'}
              </Link>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}