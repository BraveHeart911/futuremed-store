import { useState } from "react";
import { useAdminListOffers, useAdminCreateOffer, useAdminUpdateOffer, useAdminDeleteOffer, useAdminListProducts, Offer, OfferInput } from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { formatSAR } from "@/lib/format";
import { useToast } from "@/hooks/use-toast";
import { Skeleton } from "@/components/ui/skeleton";
import { Edit, Trash, Plus } from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { useQueryClient } from "@tanstack/react-query";

export default function AdminOffers() {
  const { lang, t, dir } = useI18n();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const { data: offers, isLoading } = useAdminListOffers();
  const { data: products } = useAdminListProducts();
  const { mutate: createOffer, isPending: isCreating } = useAdminCreateOffer();
  const { mutate: updateOffer, isPending: isUpdating } = useAdminUpdateOffer();
  const { mutate: deleteOffer, isPending: isDeleting } = useAdminDeleteOffer();

  const [isOpen, setIsOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  
  const [formData, setFormData] = useState({
    titleAr: "",
    titleEn: "",
    descriptionAr: "",
    descriptionEn: "",
    productId: "",
    imageUrl: "",
    enabled: true,
  });

  const resetForm = () => {
    setFormData({
      titleAr: "",
      titleEn: "",
      descriptionAr: "",
      descriptionEn: "",
      productId: "",
      imageUrl: "",
      enabled: true,
    });
    setEditingId(null);
  };

  const handleOpenChange = (open: boolean) => {
    setIsOpen(open);
    if (!open) resetForm();
  };

  const handleEdit = (offer: Offer) => {
    setFormData({
      titleAr: offer.titleAr,
      titleEn: offer.titleEn,
      descriptionAr: offer.descriptionAr || "",
      descriptionEn: offer.descriptionEn || "",
      productId: offer.productId.toString(),
      imageUrl: offer.imageUrl || "",
      enabled: offer.enabled,
    });
    setEditingId(offer.id);
    setIsOpen(true);
  };

  const handleDelete = (id: number) => {
    if (confirm(lang === 'ar' ? 'هل أنت متأكد من الحذف؟' : 'Are you sure you want to delete this offer?')) {
      deleteOffer({ id }, {
        onSuccess: () => {
          queryClient.invalidateQueries({ queryKey: ['/api/admin/offers'] });
          toast({ title: t('common.save'), description: lang === 'ar' ? 'تم الحذف بنجاح' : 'Deleted successfully' });
        },
        onError: () => {
          toast({ title: t('common.error'), variant: 'destructive' });
        }
      });
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const data: OfferInput = {
      titleAr: formData.titleAr,
      titleEn: formData.titleEn,
      descriptionAr: formData.descriptionAr || "",
      descriptionEn: formData.descriptionEn || "",
      productId: parseInt(formData.productId),
      imageUrl: formData.imageUrl || null,
      enabled: formData.enabled,
    };
    
    if (editingId) {
      updateOffer({ id: editingId, data }, {
        onSuccess: () => {
          queryClient.invalidateQueries({ queryKey: ['/api/admin/offers'] });
          setIsOpen(false);
          toast({ title: t('common.save'), description: lang === 'ar' ? 'تم التحديث بنجاح' : 'Updated successfully' });
        },
        onError: () => {
          toast({ title: t('common.error'), variant: 'destructive' });
        }
      });
    } else {
      createOffer({ data }, {
        onSuccess: () => {
          queryClient.invalidateQueries({ queryKey: ['/api/admin/offers'] });
          setIsOpen(false);
          toast({ title: t('common.save'), description: lang === 'ar' ? 'تم الإنشاء بنجاح' : 'Created successfully' });
        },
        onError: () => {
          toast({ title: t('common.error'), variant: 'destructive' });
        }
      });
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <h1 className="text-3xl font-bold">{t('admin.offers')}</h1>
        <Dialog open={isOpen} onOpenChange={handleOpenChange}>
          <DialogTrigger asChild>
            <Button className="gap-2">
              <Plus className="w-4 h-4" /> {t('common.create')}
            </Button>
          </DialogTrigger>
          <DialogContent className="sm:max-w-[500px]">
            <DialogHeader>
              <DialogTitle>{editingId ? t('common.edit') : t('common.create')}</DialogTitle>
            </DialogHeader>
            <form onSubmit={handleSubmit} className="space-y-4 pt-4">
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label>{lang === 'ar' ? 'العنوان (عربي)' : 'Title (Arabic)'}</Label>
                  <Input value={formData.titleAr} onChange={e => setFormData({...formData, titleAr: e.target.value})} required dir="rtl" />
                </div>
                <div className="space-y-2">
                  <Label>{lang === 'ar' ? 'العنوان (إنجليزي)' : 'Title (English)'}</Label>
                  <Input value={formData.titleEn} onChange={e => setFormData({...formData, titleEn: e.target.value})} required dir="ltr" />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label>{lang === 'ar' ? 'الوصف (عربي)' : 'Description (Arabic)'}</Label>
                  <Input value={formData.descriptionAr} onChange={e => setFormData({...formData, descriptionAr: e.target.value})} dir="rtl" />
                </div>
                <div className="space-y-2">
                  <Label>{lang === 'ar' ? 'الوصف (إنجليزي)' : 'Description (English)'}</Label>
                  <Input value={formData.descriptionEn} onChange={e => setFormData({...formData, descriptionEn: e.target.value})} dir="ltr" />
                </div>
              </div>
              <div className="space-y-2">
                <Label>{lang === 'ar' ? 'المنتج' : 'Product'}</Label>
                <Select value={formData.productId} onValueChange={(val) => setFormData({...formData, productId: val})}>
                  <SelectTrigger dir={dir}>
                    <SelectValue placeholder={lang === 'ar' ? 'اختر منتج' : 'Select a product'} />
                  </SelectTrigger>
                  <SelectContent>
                    {products?.map(p => (
                      <SelectItem key={p.id} value={p.id.toString()}>{p.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>{lang === 'ar' ? 'رابط الصورة (اختياري)' : 'Image URL (Optional)'}</Label>
                <Input value={formData.imageUrl} onChange={e => setFormData({...formData, imageUrl: e.target.value})} dir="ltr" />
              </div>
              <div className="flex items-center justify-between border p-4 rounded-lg">
                <Label>{lang === 'ar' ? 'مفعل' : 'Active'}</Label>
                <Switch checked={formData.enabled} onCheckedChange={(c) => setFormData({...formData, enabled: c})} />
              </div>
              <div className="flex justify-end gap-2 pt-4">
                <Button type="button" variant="outline" onClick={() => setIsOpen(false)}>{t('common.cancel')}</Button>
                <Button type="submit" disabled={isCreating || isUpdating}>{t('common.save')}</Button>
              </div>
            </form>
          </DialogContent>
        </Dialog>
      </div>

      <div className="border rounded-lg bg-card overflow-x-auto w-full [&>div]:overflow-visible" role="region" aria-label="Offers table" tabIndex={0}>
        <Table className="min-w-[600px]">
          <TableHeader>
            <TableRow>
              <TableHead>{lang === 'ar' ? 'العنوان' : 'Title'}</TableHead>
              <TableHead>{lang === 'ar' ? 'المنتج' : 'Product'}</TableHead>
              <TableHead>{lang === 'ar' ? 'السعر' : 'Price'}</TableHead>
              <TableHead>{lang === 'ar' ? 'الحالة' : 'Status'}</TableHead>
              <TableHead className="text-end">{lang === 'ar' ? 'إجراءات' : 'Actions'}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading ? (
              Array.from({ length: 3 }).map((_, i) => (
                <TableRow key={i}>
                  <TableCell><Skeleton className="h-5 w-32" /></TableCell>
                  <TableCell><Skeleton className="h-5 w-40" /></TableCell>
                  <TableCell><Skeleton className="h-5 w-20" /></TableCell>
                  <TableCell><Skeleton className="h-5 w-16" /></TableCell>
                  <TableCell><Skeleton className="h-8 w-16 ms-auto" /></TableCell>
                </TableRow>
              ))
            ) : offers?.length === 0 ? (
              <TableRow>
                <TableCell colSpan={5} className="text-center py-8 text-muted-foreground">
                  {lang === 'ar' ? 'لا يوجد عروض.' : 'No offers found.'}
                </TableCell>
              </TableRow>
            ) : (
              offers?.map((offer) => (
                <TableRow key={offer.id}>
                  <TableCell className="font-medium">
                    {lang === 'ar' ? offer.titleAr : offer.titleEn}
                  </TableCell>
                  <TableCell>{offer.productName}</TableCell>
                  <TableCell>{formatSAR(offer.productPrice)}</TableCell>
                  <TableCell>
                    <span className={`px-2 py-1 rounded-full text-xs ${offer.enabled ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-800'}`}>
                      {offer.enabled ? (lang === 'ar' ? 'نشط' : 'Active') : (lang === 'ar' ? 'غير نشط' : 'Inactive')}
                    </span>
                  </TableCell>
                  <TableCell className="text-end space-x-2 rtl:space-x-reverse">
                    <Button variant="ghost" size="icon" onClick={() => handleEdit(offer)}>
                      <Edit className="w-4 h-4" />
                    </Button>
                    <Button variant="ghost" size="icon" className="text-destructive" onClick={() => handleDelete(offer.id)} disabled={isDeleting}>
                      <Trash className="w-4 h-4" />
                    </Button>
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