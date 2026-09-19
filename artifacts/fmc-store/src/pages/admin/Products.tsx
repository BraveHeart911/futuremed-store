import { useState } from "react";
import {
  useAdminListProducts,
  getAdminListProductsQueryKey,
  useAdminCreateProduct,
  useAdminUpdateProduct,
  useAdminDeleteProduct,
  useListCategories
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { useForm, useFieldArray } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { formatSAR } from "@/lib/format";
import { useToast } from "@/hooks/use-toast";
import { Plus, Edit, Trash2, Search, ArrowUp, ArrowDown, Image as ImageIcon } from "lucide-react";
import type { Product, ProductMediaInput } from "@workspace/api-client-react";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { getPrimaryImageUrl } from "@/pages/Shop";
import { useI18n } from "@/lib/i18n";
import { getCategoryDisplay } from "@/lib/categories";

export default function AdminProducts() {
  const { lang, t, dir } = useI18n();

  const imageSchema = z.object({
    url: z.string().url(lang === 'ar' ? 'يجب أن يكون رابطاً صالحاً' : "Must be a valid URL"),
    primary: z.boolean().default(false),
    alt: z.string().optional().nullable(),
    publication: z.enum(["draft", "published"]).default("published"),
  });

  const productSchema = z.object({
    name: z.string().min(2, lang === 'ar' ? 'الاسم مطلوب' : "Name is required"),
    sku: z.string().min(2, lang === 'ar' ? 'رمز SKU مطلوب' : "SKU is required"),
    description: z.string().optional().nullable(),
    price: z.coerce.number().min(0.01, lang === 'ar' ? 'السعر يجب أن يكون أكبر من 0' : "Price must be greater than 0"),
    compareAtPrice: z.coerce.number().optional().nullable(),
    categoryId: z.coerce.number().min(1, lang === 'ar' ? 'الفئة مطلوبة' : "Category is required"),
    imageUrl: z.string().url().optional().nullable().or(z.literal("")),
    inStock: z.boolean().default(true),
    stockQty: z.coerce.number().optional(),
    featured: z.boolean().default(false),
    images: z.array(imageSchema).optional(),
  });

  type ProductFormValues = z.infer<typeof productSchema>;

  const [search, setSearch] = useState("");
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [isDeleteOpen, setIsDeleteOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [productToDelete, setProductToDelete] = useState<Product | null>(null);

  const queryClient = useQueryClient();
  const { toast } = useToast();

  const { data: products, isLoading } = useAdminListProducts();
  const { data: categories } = useListCategories();

  const { mutate: createProduct, isPending: isCreating } = useAdminCreateProduct();
  const { mutate: updateProduct, isPending: isUpdating } = useAdminUpdateProduct();
  const { mutate: deleteProduct, isPending: isDeleting } = useAdminDeleteProduct();

  const form = useForm<ProductFormValues>({
    resolver: zodResolver(productSchema),
    defaultValues: {
      name: "",
      sku: "",
      description: "",
      price: 0,
      compareAtPrice: null,
      categoryId: 1,
      imageUrl: "",
      inStock: true,
      stockQty: 0,
      featured: false,
      images: [],
    },
  });

  const { fields: imageFields, append, remove, move } = useFieldArray({
    control: form.control,
    name: "images"
  });

  const filteredProducts = products?.filter(p =>
    p.name.toLowerCase().includes(search.toLowerCase()) ||
    p.sku.toLowerCase().includes(search.toLowerCase())
  );

  const handleOpenCreate = () => {
    setEditingProduct(null);
    form.reset({
      name: "", sku: "", description: "", price: 0, compareAtPrice: null,
      categoryId: categories?.[0]?.id || 1, imageUrl: "", inStock: true, stockQty: 0, featured: false,
      images: [],
    });
    setIsFormOpen(true);
  };

  const handleOpenEdit = (product: Product) => {
    setEditingProduct(product);

    const sortedMedia = [...(product.media || [])].sort((a, b) => (a.order ?? 0) - (b.order ?? 0));

    const existingImages = sortedMedia
      .filter(m => m.type === "image")
      .map(m => ({
        url: m.url,
        primary: m.primary,
        alt: m.alt || "",
        publication: (m.publication === "draft" ? "draft" : "published") as "draft" | "published",
      }));

    form.reset({
      name: product.name,
      sku: product.sku,
      description: product.description || "",
      price: product.price,
      compareAtPrice: product.compareAtPrice || null,
      categoryId: product.categoryId,
      imageUrl: product.imageUrl || "",
      inStock: product.inStock,
      stockQty: product.stockQty || 0,
      featured: product.featured || false,
      images: existingImages,
    });
    setIsFormOpen(true);
  };

  const handleOpenDelete = (product: Product) => {
    setProductToDelete(product);
    setIsDeleteOpen(true);
  };

  const onSubmit = (values: ProductFormValues) => {
    const nonImageMedia = editingProduct?.media?.filter(m => m.type !== 'image') || [];

    const newImageMedia: ProductMediaInput[] = (values.images || []).map((img, index) => ({
      type: "image",
      url: img.url,
      primary: img.primary,
      alt: img.alt || null,
      publication: img.publication,
      order: index
    }));

    if (newImageMedia.length > 0 && !newImageMedia.some(m => m.primary)) {
      newImageMedia[0].primary = true;
    }

    const finalMedia = [...newImageMedia, ...nonImageMedia];

    const { images, ...baseValues } = values;

    const dataToSend = {
      ...baseValues,
      media: finalMedia
    };

    if (editingProduct) {
      updateProduct({ id: editingProduct.id, data: dataToSend }, {
        onSuccess: () => {
          queryClient.invalidateQueries({ queryKey: getAdminListProductsQueryKey() });
          setIsFormOpen(false);
          toast({ title: t('common.save'), description: lang === 'ar' ? 'تم تحديث المنتج بنجاح' : 'Product updated successfully' });
        },
        onError: () => toast({ title: t('common.error'), variant: 'destructive' })
      });
    } else {
      createProduct({ data: dataToSend }, {
        onSuccess: () => {
          queryClient.invalidateQueries({ queryKey: getAdminListProductsQueryKey() });
          setIsFormOpen(false);
          toast({ title: t('common.save'), description: lang === 'ar' ? 'تم إنشاء المنتج بنجاح' : 'Product created successfully' });
        },
        onError: () => toast({ title: t('common.error'), variant: 'destructive' })
      });
    }
  };

  const confirmDelete = () => {
    if (!productToDelete) return;
    deleteProduct({ id: productToDelete.id }, {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: getAdminListProductsQueryKey() });
        setIsDeleteOpen(false);
        toast({ title: t('common.save'), description: lang === 'ar' ? 'تم الحذف بنجاح' : 'Deleted successfully' });
      },
      onError: () => toast({ title: t('common.error'), variant: 'destructive' })
    });
  };

  const isBusy = isCreating || isUpdating || isDeleting;

  return (
    <div className="min-w-0 space-y-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <h1 className="text-3xl font-bold tracking-tight">{t('admin.products')}</h1>
        <Button onClick={handleOpenCreate} className="shrink-0">
          <Plus className="w-4 h-4 me-2" /> {t('common.create')}
        </Button>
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

      <div className="max-w-full border rounded-md bg-card overflow-x-auto [&>div]:overflow-visible" role="region" aria-label="Products table" tabIndex={0}>
        <Table className="min-w-[640px]">
          <TableHeader>
            <TableRow>
              <TableHead>{lang === 'ar' ? 'المنتج' : 'Product'}</TableHead>
              <TableHead>SKU</TableHead>
              <TableHead>{t('shop.categories')}</TableHead>
              <TableHead className="text-end">{t('product.price')}</TableHead>
              <TableHead className="text-center">{lang === 'ar' ? 'المخزون' : 'Stock'}</TableHead>
              <TableHead className="text-end">{lang === 'ar' ? 'إجراءات' : 'Actions'}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading ? (
              <TableRow>
                <TableCell colSpan={6} className="text-center py-8">{t('common.loading')}</TableCell>
              </TableRow>
            ) : filteredProducts?.length === 0 ? (
              <TableRow>
                <TableCell colSpan={6} className="text-center py-8 text-muted-foreground">{lang === 'ar' ? 'لا يوجد منتجات' : 'No products found.'}</TableCell>
              </TableRow>
            ) : (
              filteredProducts?.map((product) => {
                const primaryImage = getPrimaryImageUrl(product);
                return (
                <TableRow key={product.id}>
                  <TableCell className="font-medium">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded border bg-white overflow-hidden shrink-0 flex items-center justify-center">
                        {primaryImage ? (
                          <img src={primaryImage} alt="" className="w-full h-full object-contain" />
                        ) : (
                          <span className="text-[8px] text-muted-foreground">Img</span>
                        )}
                      </div>
                      <span className="line-clamp-1">{product.name}</span>
                    </div>
                  </TableCell>
                  <TableCell className="font-mono text-xs" dir="ltr">{product.sku}</TableCell>
                  <TableCell>{lang === 'ar' ? getCategoryDisplay(product.categoryName).nameAr : getCategoryDisplay(product.categoryName).nameEn}</TableCell>
                  <TableCell className="text-end font-medium text-primary">{formatSAR(product.price)}</TableCell>
                  <TableCell className="text-center">
                    {product.inStock ? (
                      <span className="inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium bg-green-100 text-green-800">
                        {lang === 'ar' ? 'نعم' : 'Yes'} {product.stockQty ? `(${product.stockQty})` : ''}
                      </span>
                    ) : (
                      <span className="inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium bg-red-100 text-red-800">
                        {lang === 'ar' ? 'لا' : 'No'}
                      </span>
                    )}
                  </TableCell>
                  <TableCell className="text-end">
                    <Button variant="ghost" size="icon" onClick={() => handleOpenEdit(product)}>
                      <Edit className="w-4 h-4" />
                    </Button>
                    <Button variant="ghost" size="icon" className="text-destructive" onClick={() => handleOpenDelete(product)}>
                      <Trash2 className="w-4 h-4" />
                    </Button>
                  </TableCell>
                </TableRow>
                );
              })
            )}
          </TableBody>
        </Table>
      </div>

      <Dialog open={isFormOpen} onOpenChange={setIsFormOpen}>
        <DialogContent className="sm:max-w-[600px] max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editingProduct ? t('common.edit') : t('common.create')}</DialogTitle>
          </DialogHeader>
          <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4 py-4">
              <div className="grid grid-cols-2 gap-4">
                <FormField
                  control={form.control}
                  name="name"
                  render={({ field }) => (
                    <FormItem className="col-span-2">
                      <FormLabel>{lang === 'ar' ? 'اسم المنتج' : 'Product Name'}</FormLabel>
                      <FormControl><Input {...field} /></FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="sku"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>SKU</FormLabel>
                      <FormControl><Input {...field} dir="ltr" /></FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="categoryId"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>{lang === 'ar' ? 'الفئة' : 'Category'}</FormLabel>
                      <Select
                        onValueChange={(val) => field.onChange(parseInt(val))}
                        value={field.value.toString()}
                      >
                        <FormControl>
                          <SelectTrigger dir={dir}>
                            <SelectValue placeholder={lang === 'ar' ? 'اختر فئة' : 'Select a category'} />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          {categories?.map((cat) => (
                            <SelectItem key={cat.id} value={cat.id.toString()}>{lang === 'ar' ? getCategoryDisplay(cat.name).nameAr : getCategoryDisplay(cat.name).nameEn}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="price"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>{lang === 'ar' ? 'السعر (ريال)' : 'Price (SAR)'}</FormLabel>
                      <FormControl><Input type="number" step="0.01" {...field} dir="ltr" /></FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="compareAtPrice"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>{lang === 'ar' ? 'السعر قبل الخصم (اختياري)' : 'Compare at Price (Optional)'}</FormLabel>
                      <FormControl>
                        <Input type="number" step="0.01" value={field.value || ""} onChange={(e) => field.onChange(e.target.value ? parseFloat(e.target.value) : null)} dir="ltr" />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="imageUrl"
                  render={({ field }) => (
                    <FormItem className="col-span-2">
                      <FormLabel>{lang === 'ar' ? 'رابط الصورة (اختياري)' : 'Image URL (Optional)'}</FormLabel>
                      <FormControl><Input placeholder="https://..." value={field.value || ""} onChange={field.onChange} dir="ltr" /></FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="stockQty"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>{lang === 'ar' ? 'الكمية' : 'Stock Quantity'}</FormLabel>
                      <FormControl><Input type="number" {...field} dir="ltr" /></FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <div className="flex flex-col gap-4 justify-center pt-2">
                  <FormField
                    control={form.control}
                    name="inStock"
                    render={({ field }) => (
                      <FormItem className="flex items-center gap-2 space-y-0">
                        <FormControl><Switch checked={field.value} onCheckedChange={field.onChange} /></FormControl>
                        <FormLabel className="font-normal">{lang === 'ar' ? 'متوفر بالمخزون' : 'In Stock'}</FormLabel>
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="featured"
                    render={({ field }) => (
                      <FormItem className="flex items-center gap-2 space-y-0">
                        <FormControl><Switch checked={field.value} onCheckedChange={field.onChange} /></FormControl>
                        <FormLabel className="font-normal">{lang === 'ar' ? 'مميز بالرئيسية' : 'Featured on Homepage'}</FormLabel>
                      </FormItem>
                    )}
                  />
                </div>

                <div className="col-span-2 border rounded-md p-4 bg-secondary/10 mt-4 space-y-4">
                  <div className="flex items-center justify-between">
                    <h3 className="font-semibold flex items-center gap-2"><ImageIcon className="w-4 h-4" /> {lang === 'ar' ? 'معرض الصور' : 'Product Gallery (Images)'}</h3>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => append({ url: "", primary: imageFields.length === 0, alt: "", publication: "published" })}
                      disabled={imageFields.length >= 8}
                    >
                      <Plus className="w-4 h-4 me-2" /> {lang === 'ar' ? 'إضافة صورة' : 'Add Image'}
                    </Button>
                  </div>

                  {imageFields.length === 0 ? (
                    <p className="text-sm text-muted-foreground italic text-center py-4">{lang === 'ar' ? 'لا يوجد صور' : 'No images added.'}</p>
                  ) : (
                    <div className="space-y-4">
                      {imageFields.map((field, index) => (
                        <div key={field.id} className="flex flex-col sm:flex-row gap-4 p-4 border bg-card rounded-md items-start sm:items-center">
                          <div className="flex flex-col gap-2 w-full sm:w-auto flex-1">
                            <FormField
                              control={form.control}
                              name={`images.${index}.url`}
                              render={({ field }) => (
                                <FormItem>
                                  <FormLabel className="text-xs">URL</FormLabel>
                                  <FormControl><Input placeholder="https://..." {...field} dir="ltr" /></FormControl>
                                  <FormMessage />
                                </FormItem>
                              )}
                            />
                            <FormField
                              control={form.control}
                              name={`images.${index}.alt`}
                              render={({ field }) => (
                                <FormItem>
                                  <FormLabel className="text-xs">Alt Text</FormLabel>
                                  <FormControl><Input placeholder="Description..." value={field.value || ""} onChange={field.onChange} /></FormControl>
                                </FormItem>
                              )}
                            />
                          </div>

                          <div className="flex sm:flex-col gap-2 items-center sm:items-stretch w-full sm:w-auto shrink-0">
                            <FormField
                              control={form.control}
                              name={`images.${index}.primary`}
                              render={({ field }) => (
                                <FormItem className="flex items-center gap-2 space-y-0">
                                  <FormControl>
                                    <Switch
                                      checked={field.value}
                                      onCheckedChange={(checked) => {
                                        if (checked) {
                                          imageFields.forEach((_, i) => {
                                            if (i !== index) form.setValue(`images.${i}.primary`, false);
                                          });
                                        }
                                        field.onChange(checked);
                                      }}
                                    />
                                  </FormControl>
                                  <FormLabel className="font-normal text-xs whitespace-nowrap">Primary</FormLabel>
                                </FormItem>
                              )}
                            />

                            <FormField
                              control={form.control}
                              name={`images.${index}.publication`}
                              render={({ field }) => (
                                <FormItem>
                                  <Select onValueChange={field.onChange} value={field.value}>
                                    <FormControl>
                                      <SelectTrigger className="h-8 text-xs" dir="ltr">
                                        <SelectValue />
                                      </SelectTrigger>
                                    </FormControl>
                                    <SelectContent>
                                      <SelectItem value="published">Published</SelectItem>
                                      <SelectItem value="draft">Draft</SelectItem>
                                    </SelectContent>
                                  </Select>
                                </FormItem>
                              )}
                            />
                          </div>

                          <div className="flex sm:flex-col gap-1 items-center justify-end w-full sm:w-auto ms-auto">
                            <div className="flex gap-1">
                              <Button type="button" variant="ghost" size="icon" className="h-8 w-8" onClick={() => move(index, index - 1)} disabled={index === 0}>
                                <ArrowUp className="w-4 h-4" />
                              </Button>
                              <Button type="button" variant="ghost" size="icon" className="h-8 w-8" onClick={() => move(index, index + 1)} disabled={index === imageFields.length - 1}>
                                <ArrowDown className="w-4 h-4" />
                              </Button>
                            </div>
                            <Button type="button" variant="ghost" size="sm" className="h-8 text-destructive px-2" onClick={() => remove(index)}>
                              <Trash2 className="w-4 h-4" />
                            </Button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

              </div>
              <DialogFooter className="pt-4">
                <Button variant="outline" type="button" onClick={() => setIsFormOpen(false)}>{t('common.cancel')}</Button>
                <Button type="submit" disabled={isBusy}>
                  {isBusy ? t('common.loading') : t('common.save')}
                </Button>
              </DialogFooter>
            </form>
          </Form>
        </DialogContent>
      </Dialog>

      <AlertDialog open={isDeleteOpen} onOpenChange={setIsDeleteOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{lang === 'ar' ? 'تأكيد الحذف' : 'Are you sure?'}</AlertDialogTitle>
            <AlertDialogDescription>
              {lang === 'ar'
                ? 'سيتم حذف المنتج نهائياً ولا يمكن التراجع عن هذا الإجراء.'
                : 'This will permanently delete the product and remove its data.'}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t('common.cancel')}</AlertDialogCancel>
            <AlertDialogAction onClick={confirmDelete} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
              {isDeleting ? t('common.loading') : t('common.delete')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}