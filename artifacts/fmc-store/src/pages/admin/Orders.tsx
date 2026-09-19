import { useState } from "react";
import {
  useAdminListOrders,
  getAdminListOrdersQueryKey,
  useAdminUpdateOrder
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { formatSAR } from "@/lib/format";
import { useToast } from "@/hooks/use-toast";
import { Input } from "@/components/ui/input";
import { Search, ExternalLink, FileText } from "lucide-react";
import { Link } from "wouter";
import { useI18n } from "@/lib/i18n";

export default function AdminOrders() {
  const [search, setSearch] = useState("");
  const { data: orders, isLoading } = useAdminListOrders();
  const { mutate: updateOrder } = useAdminUpdateOrder();
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const { lang, t, dir } = useI18n();

  const handleStatusChange = (orderId: number, newStatus: string) => {
    updateOrder({ id: orderId, data: { status: newStatus as any } }, {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: getAdminListOrdersQueryKey() });
        toast({ title: t('common.save'), description: lang === 'ar' ? 'تم تحديث حالة الطلب بنجاح.' : "Order status has been updated successfully." });
      },
      onError: () => {
        toast({ title: t('common.error'), variant: 'destructive' });
      }
    });
  };

  const handlePaymentStatusChange = (orderId: number, newPaymentStatus: string) => {
    updateOrder({ id: orderId, data: { status: orders?.find(o => o.id === orderId)?.status || 'pending', paymentStatus: newPaymentStatus as any } }, {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: getAdminListOrdersQueryKey() });
        toast({ title: t('common.save'), description: lang === 'ar' ? 'تم تحديث حالة الدفع.' : "Order payment status has been updated." });
      },
      onError: () => {
        toast({ title: t('common.error'), variant: 'destructive' });
      }
    });
  };

  const filteredOrders = orders?.filter(o =>
    o.orderNumber.toLowerCase().includes(search.toLowerCase()) ||
    o.customerName.toLowerCase().includes(search.toLowerCase()) ||
    o.customerEmail.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <h1 className="text-3xl font-bold tracking-tight">{t('admin.orders')}</h1>
      </div>

      <div className="flex items-center gap-2 max-w-sm">
        <div className="relative flex-1">
          <Search className={`absolute ${dir === 'rtl' ? 'right-3' : 'left-3'} top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground`} />
          <Input
            placeholder={t('common.search')}
            className={dir === 'rtl' ? 'pr-9' : 'pl-9'}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
      </div>

      <div className="border rounded-md bg-card overflow-x-auto w-full [&>div]:overflow-visible" role="region" aria-label="Orders table" tabIndex={0}>
        <Table className="min-w-[800px]">
          <TableHeader>
            <TableRow>
              <TableHead>{lang === 'ar' ? 'رقم الطلب' : 'Order #'}</TableHead>
              <TableHead>{lang === 'ar' ? 'التاريخ' : 'Date'}</TableHead>
              <TableHead>{lang === 'ar' ? 'العميل' : 'Customer'}</TableHead>
              <TableHead>{lang === 'ar' ? 'المجموع' : 'Total'}</TableHead>
              <TableHead>{lang === 'ar' ? 'الدفع' : 'Payment'}</TableHead>
              <TableHead>{lang === 'ar' ? 'الحالة' : 'Status'}</TableHead>
              <TableHead className="text-end">{lang === 'ar' ? 'إجراءات' : 'Actions'}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading ? (
              <TableRow>
                <TableCell colSpan={7} className="text-center py-8">{t('common.loading')}</TableCell>
              </TableRow>
            ) : filteredOrders?.length === 0 ? (
              <TableRow>
                <TableCell colSpan={7} className="text-center py-8 text-muted-foreground">{lang === 'ar' ? 'لا يوجد طلبات.' : 'No orders found.'}</TableCell>
              </TableRow>
            ) : (
              filteredOrders?.map((order) => (
                <TableRow key={order.id}>
                  <TableCell className="font-medium font-mono" dir="ltr">{order.orderNumber}</TableCell>
                  <TableCell className="text-muted-foreground text-sm whitespace-nowrap">
                    {new Date(order.createdAt).toLocaleDateString(lang === 'ar' ? 'ar-SA' : 'en-US')}
                  </TableCell>
                  <TableCell>
                    <div className="font-medium">{order.customerName}</div>
                    <div className="text-xs text-muted-foreground" dir="ltr">{order.customerEmail}</div>
                    {order.invoiceRequestedAt && (
                      <Badge variant="outline" className="mt-1 bg-amber-50 text-amber-600 border-amber-200 gap-1 text-[10px] px-1 py-0 h-4">
                        <FileText className="w-3 h-3" /> {lang === 'ar' ? 'طلب فاتورة' : 'Invoice Req'}
                      </Badge>
                    )}
                  </TableCell>
                  <TableCell className="font-medium text-primary whitespace-nowrap">{formatSAR(order.total)}</TableCell>
                  <TableCell>
                    <Select
                      defaultValue={order.paymentStatus}
                      onValueChange={(val) => handlePaymentStatusChange(order.id, val)}
                    >
                      <SelectTrigger dir={dir} className={`h-8 text-xs font-semibold border-none w-28 ${order.paymentStatus === 'paid' ? 'bg-green-100 text-green-800' : 'bg-amber-100 text-amber-800'}`}>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="pending">{lang === 'ar' ? 'معلق' : 'Pending'}</SelectItem>
                        <SelectItem value="paid">{lang === 'ar' ? 'مدفوع' : 'Paid'}</SelectItem>
                        <SelectItem value="failed">{lang === 'ar' ? 'فشل' : 'Failed'}</SelectItem>
                        <SelectItem value="refunded">{lang === 'ar' ? 'مسترد' : 'Refunded'}</SelectItem>
                      </SelectContent>
                    </Select>
                  </TableCell>
                  <TableCell>
                    <Select
                      defaultValue={order.status}
                      onValueChange={(val) => handleStatusChange(order.id, val)}
                    >
                      <SelectTrigger dir={dir} className="h-8 text-xs font-semibold w-32 bg-secondary/50">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="pending">{lang === 'ar' ? 'معلق' : 'Pending'}</SelectItem>
                        <SelectItem value="processing">{lang === 'ar' ? 'قيد التجهيز' : 'Processing'}</SelectItem>
                        <SelectItem value="shipped">{lang === 'ar' ? 'تم الشحن' : 'Shipped'}</SelectItem>
                        <SelectItem value="delivered">{lang === 'ar' ? 'تم التوصيل' : 'Delivered'}</SelectItem>
                        <SelectItem value="cancelled">{lang === 'ar' ? 'ملغي' : 'Cancelled'}</SelectItem>
                      </SelectContent>
                    </Select>
                  </TableCell>
                  <TableCell className="text-end">
                    <Link href={`/orders/${order.id}`} className="inline-flex items-center justify-center rounded-md text-sm font-medium transition-colors hover:bg-accent hover:text-accent-foreground h-8 w-8">
                      <ExternalLink className="w-4 h-4 text-muted-foreground" />
                    </Link>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}