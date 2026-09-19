import { useState } from "react";
import { useAdminListTasks, useAdminCreateTask, useAdminUpdateTask, useAdminDeleteTask, AdminTaskCategory, AdminTaskInputCategory, AdminTask, AdminTaskInput } from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { Skeleton } from "@/components/ui/skeleton";
import { Edit, Trash, Plus, CheckCircle2, Circle } from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { useQueryClient } from "@tanstack/react-query";
import { format } from "date-fns";

export default function AdminTasks() {
  const { lang, t, dir } = useI18n();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const { data: tasks, isLoading } = useAdminListTasks();
  const { mutate: createTask, isPending: isCreating } = useAdminCreateTask();
  const { mutate: updateTask, isPending: isUpdating } = useAdminUpdateTask();
  const { mutate: deleteTask, isPending: isDeleting } = useAdminDeleteTask();

  const [isOpen, setIsOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  
  const [formData, setFormData] = useState({
    title: "",
    category: "orders" as AdminTaskInputCategory,
    completed: false,
    orderId: "",
  });

  const resetForm = () => {
    setFormData({
      title: "",
      category: "orders",
      completed: false,
      orderId: "",
    });
    setEditingId(null);
  };

  const handleOpenChange = (open: boolean) => {
    setIsOpen(open);
    if (!open) resetForm();
  };

  const handleEdit = (task: AdminTask) => {
    setFormData({
      title: task.title,
      category: task.category as AdminTaskInputCategory,
      completed: task.completed,
      orderId: task.orderId?.toString() || "",
    });
    setEditingId(task.id);
    setIsOpen(true);
  };

  const handleDelete = (id: number) => {
    if (confirm(lang === 'ar' ? 'هل أنت متأكد من الحذف؟' : 'Are you sure you want to delete this task?')) {
      deleteTask({ id }, {
        onSuccess: () => {
          queryClient.invalidateQueries({ queryKey: ['/api/admin/tasks'] });
          toast({ title: t('common.save'), description: lang === 'ar' ? 'تم الحذف بنجاح' : 'Deleted successfully' });
        },
        onError: () => {
          toast({ title: t('common.error'), variant: 'destructive' });
        }
      });
    }
  };

  const handleToggleComplete = (task: AdminTask) => {
    updateTask({ id: task.id, data: { completed: !task.completed } }, {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: ['/api/admin/tasks'] });
      },
      onError: () => {
        toast({ title: t('common.error'), variant: 'destructive' });
      }
    });
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const data: AdminTaskInput = {
      title: formData.title,
      category: formData.category,
      completed: formData.completed,
      orderId: formData.orderId ? parseInt(formData.orderId) : null,
    };
    
    if (editingId) {
      updateTask({ id: editingId, data }, {
        onSuccess: () => {
          queryClient.invalidateQueries({ queryKey: ['/api/admin/tasks'] });
          setIsOpen(false);
          toast({ title: t('common.save'), description: lang === 'ar' ? 'تم التحديث بنجاح' : 'Updated successfully' });
        },
        onError: () => {
          toast({ title: t('common.error'), variant: 'destructive' });
        }
      });
    } else {
      createTask({ data }, {
        onSuccess: () => {
          queryClient.invalidateQueries({ queryKey: ['/api/admin/tasks'] });
          setIsOpen(false);
          toast({ title: t('common.save'), description: lang === 'ar' ? 'تم الإنشاء بنجاح' : 'Created successfully' });
        },
        onError: () => {
          toast({ title: t('common.error'), variant: 'destructive' });
        }
      });
    }
  };

  const CATEGORIES = [
    { value: 'orders', labelEn: 'Orders', labelAr: 'الطلبات' },
    { value: 'payments', labelEn: 'Payments', labelAr: 'المدفوعات' },
    { value: 'invoices', labelEn: 'Invoices', labelAr: 'الفواتير' },
    { value: 'inventory', labelEn: 'Inventory', labelAr: 'المخزون' },
    { value: 'delivery', labelEn: 'Delivery', labelAr: 'التوصيل' },
  ];

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <h1 className="text-3xl font-bold">{t('admin.tasks')}</h1>
        <Dialog open={isOpen} onOpenChange={handleOpenChange}>
          <DialogTrigger asChild>
            <Button className="gap-2">
              <Plus className="w-4 h-4" /> {t('common.create')}
            </Button>
          </DialogTrigger>
          <DialogContent className="sm:max-w-[425px]">
            <DialogHeader>
              <DialogTitle>{editingId ? t('common.edit') : t('common.create')}</DialogTitle>
            </DialogHeader>
            <form onSubmit={handleSubmit} className="space-y-4 pt-4">
              <div className="space-y-2">
                <Label>{lang === 'ar' ? 'العنوان' : 'Title'}</Label>
                <Input value={formData.title} onChange={e => setFormData({...formData, title: e.target.value})} required />
              </div>
              <div className="space-y-2">
                <Label>{lang === 'ar' ? 'الفئة' : 'Category'}</Label>
                <Select value={formData.category} onValueChange={(val: any) => setFormData({...formData, category: val})}>
                  <SelectTrigger dir={dir}>
                    <SelectValue placeholder={lang === 'ar' ? 'اختر الفئة' : 'Select category'} />
                  </SelectTrigger>
                  <SelectContent>
                    {CATEGORIES.map(c => (
                      <SelectItem key={c.value} value={c.value}>{lang === 'ar' ? c.labelAr : c.labelEn}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>{lang === 'ar' ? 'رقم الطلب (اختياري)' : 'Order ID (Optional)'}</Label>
                <Input type="number" value={formData.orderId} onChange={e => setFormData({...formData, orderId: e.target.value})} dir="ltr" />
              </div>
              <div className="flex items-center justify-between border p-4 rounded-lg mt-2">
                <Label>{lang === 'ar' ? 'مكتمل' : 'Completed'}</Label>
                <Switch checked={formData.completed} onCheckedChange={(c) => setFormData({...formData, completed: c})} />
              </div>
              <div className="flex justify-end gap-2 pt-4">
                <Button type="button" variant="outline" onClick={() => setIsOpen(false)}>{t('common.cancel')}</Button>
                <Button type="submit" disabled={isCreating || isUpdating}>{t('common.save')}</Button>
              </div>
            </form>
          </DialogContent>
        </Dialog>
      </div>

      <div className="border rounded-lg bg-card overflow-x-auto w-full [&>div]:overflow-visible" role="region" aria-label="Tasks table" tabIndex={0}>
        <Table className="min-w-[600px]">
          <TableHeader>
            <TableRow>
              <TableHead className="w-12"></TableHead>
              <TableHead>{lang === 'ar' ? 'العنوان' : 'Title'}</TableHead>
              <TableHead>{lang === 'ar' ? 'الفئة' : 'Category'}</TableHead>
              <TableHead>{lang === 'ar' ? 'مرجع الطلب' : 'Order Ref'}</TableHead>
              <TableHead>{lang === 'ar' ? 'التاريخ' : 'Date'}</TableHead>
              <TableHead className="text-end">{lang === 'ar' ? 'إجراءات' : 'Actions'}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading ? (
              Array.from({ length: 5 }).map((_, i) => (
                <TableRow key={i}>
                  <TableCell><Skeleton className="h-5 w-5 rounded-full" /></TableCell>
                  <TableCell><Skeleton className="h-5 w-48" /></TableCell>
                  <TableCell><Skeleton className="h-5 w-20" /></TableCell>
                  <TableCell><Skeleton className="h-5 w-16" /></TableCell>
                  <TableCell><Skeleton className="h-5 w-24" /></TableCell>
                  <TableCell><Skeleton className="h-8 w-16 ms-auto" /></TableCell>
                </TableRow>
              ))
            ) : tasks?.length === 0 ? (
              <TableRow>
                <TableCell colSpan={6} className="text-center py-8 text-muted-foreground">
                  {lang === 'ar' ? 'لا يوجد مهام.' : 'No tasks found.'}
                </TableCell>
              </TableRow>
            ) : (
              tasks?.map((task) => {
                const catInfo = CATEGORIES.find(c => c.value === task.category);
                const displayCat = lang === 'ar' ? (catInfo?.labelAr || task.category) : (catInfo?.labelEn || task.category);
                
                return (
                  <TableRow key={task.id} className={task.completed ? "opacity-60" : ""}>
                    <TableCell>
                      <button onClick={() => handleToggleComplete(task)} className="text-primary hover:text-primary/80 transition-colors">
                        {task.completed ? <CheckCircle2 className="w-5 h-5" /> : <Circle className="w-5 h-5" />}
                      </button>
                    </TableCell>
                    <TableCell className={`font-medium ${task.completed ? "line-through text-muted-foreground" : ""}`}>
                      {task.title}
                    </TableCell>
                    <TableCell>
                      <span className="capitalize text-xs bg-secondary px-2 py-1 rounded-full font-medium">
                        {displayCat}
                      </span>
                    </TableCell>
                    <TableCell className="font-mono text-muted-foreground" dir="ltr">
                      {task.orderId ? `#${task.orderId}` : '-'}
                    </TableCell>
                    <TableCell className="text-muted-foreground text-sm">
                      {format(new Date(task.createdAt), "MMM d, yyyy")}
                    </TableCell>
                    <TableCell className="text-end space-x-2 rtl:space-x-reverse">
                      <Button variant="ghost" size="icon" onClick={() => handleEdit(task)}>
                        <Edit className="w-4 h-4" />
                      </Button>
                      <Button variant="ghost" size="icon" className="text-destructive" onClick={() => handleDelete(task.id)} disabled={isDeleting}>
                        <Trash className="w-4 h-4" />
                      </Button>
                    </TableCell>
                  </TableRow>
                );
              })
            )}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}