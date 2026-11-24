import { useEffect, useState } from "react";
import { useForm, useFieldArray } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { useQueryClient } from "@tanstack/react-query";
import { useAdminCreateProduct, useAdminUpdateProduct } from "@workspace/api-client-react";
import type { AdminProduct, Category, ProductMediaInput, ProductMedia } from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from "@/components/ui/dialog";
import { Form, FormControl, FormField, FormItem, FormMessage } from "@/components/ui/form";
import { Label as FormLabel } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Plus, Trash2, ArrowUp, ArrowDown, Image as ImageIcon, AlertTriangle, Info } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { useI18n } from "@/lib/i18n";
import { getCategoryDisplay } from "@/lib/categories";
import { invalidateProductData, missingLabel, parseServerError, sortedMedia, type ServerProblem } from "./product-admin-utils";

const NONE = "__none__";
const bundledImagePath = (value: string) =>
  /^\/product-images\/batch-1\/[a-z0-9-]+\.png$/.test(value) ||
  /^\/product-images\/rebuild\/assets\/[a-z0-9-]+\/\d{2}-(primary|gallery)\.webp$/.test(value);

const imageSchema = z.object({
  url: z.string().trim().refine(v => bundledImagePath(v) || z.string().url().safeParse(v).success, "URL"),
  primary: z.boolean(),
  alt: z.string().optional().nullable(),
  publication: z.enum(["draft", "published"]),
});

const optNum = (int: boolean) =>
  z
    .string()
    .trim()
    .refine((v) => v === "" || (!isNaN(Number(v)) && Number(v) >= 0 && (!int || Number.isInteger(Number(v)))), "invalid");

const schema = z.object({
  nameAr: z.string().trim().min(2, "min2"),
  nameEn: z.string().trim().min(2, "min2"),
  sku: z.string(),
  barcode: z.string(),
  currency: z.enum(["unknown", "SAR"]),
  cost: optNum(false),
  vatRate: optNum(false),
  priceTaxInclusion: z.enum(["unspecified", "inclusive", "exclusive"]),
  partNumber: z.string(),
  productManufacturer: z.string(),
  identityReview: z.string(),
  description: z.string(),
  price: optNum(false),
  compareAtPrice: optNum(false),
  categoryId: z.string(),
  imageUrl: z.string().trim().refine((v) => v === "" || bundledImagePath(v) || /^https?:\/\/.+/i.test(v), "url"),
  inStock: z.enum(["unknown", "yes", "no"]),
  stockQty: optNum(true),
  featured: z.boolean(),
  images: z.array(imageSchema),
});

type Values = z.infer<typeof schema>;

const empty: Values = {
  nameAr: "", nameEn: "", sku: "", barcode: "", currency: "unknown", cost: "", vatRate: "", priceTaxInclusion: "unspecified", partNumber: "", productManufacturer: "", identityReview: "", description: "", price: "", compareAtPrice: "",
  categoryId: NONE, imageUrl: "", inStock: "unknown", stockQty: "", featured: false, images: [],
};

function toValues(p: AdminProduct): Values {
  return {
    nameAr: p.nameAr ?? "",
    nameEn: p.nameEn ?? "",
    sku: p.sku ?? "",
    barcode: p.barcode ?? "",
    currency: p.currency === "SAR" ? "SAR" : "unknown",
    cost: p.cost == null ? "" : String(p.cost),
    vatRate: p.vatRate == null ? "" : String(p.vatRate),
    priceTaxInclusion: p.priceTaxInclusion ?? "unspecified",
    partNumber: p.partNumber ?? "",
    productManufacturer: p.productManufacturer ?? "",
    identityReview: p.identityReview ?? "",
    description: p.description ?? "",
    price: p.price == null ? "" : String(p.price),
    compareAtPrice: p.compareAtPrice == null ? "" : String(p.compareAtPrice),
    categoryId: p.categoryId == null ? NONE : String(p.categoryId),
    imageUrl: p.imageUrl ?? "",
    inStock: p.inStock == null ? "unknown" : p.inStock ? "yes" : "no",
    stockQty: p.stockQty == null ? "" : String(p.stockQty),
    featured: !!p.featured,
    images: sortedMedia(p.media)
      .filter((m) => m.type === "image")
      .map((m) => ({ url: m.url, primary: m.primary, alt: m.alt ?? "", publication: m.publication === "draft" ? "draft" : "published" })),
  };
}

const n = (v: string) => (v.trim() === "" ? null : Number(v));

interface Props {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  product: AdminProduct | null;
  categories: Category[] | undefined;
  onSavedPreview: (p: AdminProduct) => void;
}

export function ProductFormDialog({ open, onOpenChange, product, categories, onSavedPreview }: Props) {
  const { lang, t, dir } = useI18n();
  const ar = lang === "ar";
  const qc = useQueryClient();
  const { toast } = useToast();
  const [problem, setProblem] = useState<ServerProblem | null>(null);
  const createM = useAdminCreateProduct();
  const updateM = useAdminUpdateProduct();
  const busy = createM.isPending || updateM.isPending;

  const form = useForm<Values>({ resolver: zodResolver(schema), defaultValues: empty });
  const { fields, append, remove, move } = useFieldArray({ control: form.control, name: "images" });

  useEffect(() => {
    if (open) {
      form.reset(product ? toValues(product) : empty);
      setProblem(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, product?.id]);

  const nonImageMedia: ProductMedia[] = sortedMedia(product?.media).filter((m) => m.type !== "image");
  const legacyNoBilingual = !!product && (!product.nameAr || !product.nameEn);

  const submit = (preview: boolean) => (v: Values) => {
    setProblem(null);
    const imgs: ProductMediaInput[] = v.images.map((img, i) => ({
      type: "image", url: img.url.trim(), primary: img.primary, alt: img.alt || null, publication: img.publication, order: i,
    }));
    if (imgs.length && !imgs.some((m) => m.primary)) imgs[0].primary = true;
    const others: ProductMediaInput[] = nonImageMedia.map((m, i) => ({
      type: m.type, url: m.url, primary: false, alt: m.alt ?? null, poster: m.poster ?? null, publication: m.publication, order: imgs.length + i,
    }));
    const data = {
      nameAr: v.nameAr.trim(),
      nameEn: v.nameEn.trim(),
      sku: v.sku.trim() || null,
      barcode: v.barcode.trim() || null,
      currency: v.currency === "SAR" ? ("SAR" as const) : null,
      cost: n(v.cost),
      vatRate: n(v.vatRate),
      partNumber: v.partNumber.trim() || null,
      productManufacturer: v.productManufacturer.trim() || null,
      identityReview: v.identityReview.trim() || null,
      description: v.description.trim() || null,
      price: n(v.price),
      compareAtPrice: n(v.compareAtPrice),
      categoryId: v.categoryId === NONE ? null : Number(v.categoryId),
      imageUrl: v.imageUrl.trim() || null,
      inStock: v.inStock === "unknown" ? null : v.inStock === "yes",
      stockQty: n(v.stockQty),
      featured: v.featured,
      media: [...imgs, ...others],
    };
    const done = (saved: AdminProduct) => {
      invalidateProductData(qc);
      toast({ title: t("common.save"), description: ar ? "تم الحفظ. لم يتغير وضع النشر." : "Saved. Publication state unchanged." });
      onOpenChange(false);
      if (preview) onSavedPreview(saved);
    };
    const fail = (e: unknown) => {
      setProblem(parseServerError(e));
      toast({ title: t("common.error"), variant: "destructive" });
    };
    // Tax treatment is an explicit Admin decision on existing products only; new products start as unspecified.
    if (product) updateM.mutate({ id: product.id, data: { ...data, priceTaxInclusion: v.priceTaxInclusion } }, { onSuccess: done, onError: fail });
    else createM.mutate({ data }, { onSuccess: done, onError: fail });
  };

  const err = (key?: string) =>
    key === "min2" ? (ar ? "حرفان على الأقل" : "At least 2 characters")
    : key === "invalid" ? (ar ? "رقم غير صالح" : "Invalid number")
    : key === "url" || key === "URL" ? (ar ? "رابط غير صالح" : "Invalid URL")
    : key;

  const Msg = ({ name }: { name: keyof Values }) => {
    const m = form.formState.errors[name]?.message as string | undefined;
    return m ? <p className="text-xs font-medium text-destructive">{err(m)}</p> : null;
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[680px] max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>
            {product ? t("common.edit") : ar ? "منتج جديد (مسودة)" : "New product (draft)"}
          </DialogTitle>
          <DialogDescription>
            {product?.status === "published"
              ? ar ? "هذا المنتج منشور. إفراغ حقل مطلوب قد يرفضه الخادم." : "This product is published. Clearing a required field may be rejected by the server."
              : ar ? "الحفظ يبقي المنتج مسودة. النشر يتم فقط عبر المعاينة والتأكيد." : "Saving keeps the product as a draft. Publishing only happens through preview and confirmation."}
          </DialogDescription>
        </DialogHeader>

        {problem && (
          <div className="rounded-md border border-destructive/40 bg-destructive/5 p-3 text-sm" data-testid="status-form-error">
            <div className="flex items-center gap-2 font-medium text-destructive"><AlertTriangle className="w-4 h-4" />{problem.message}</div>
            {problem.missingFields.length > 0 && (
              <ul className="mt-2 flex flex-wrap gap-1.5">
                {problem.missingFields.map((f) => (
                  <li key={f} className="rounded bg-destructive/10 px-2 py-0.5 text-xs text-destructive">{missingLabel(f, lang)}</li>
                ))}
              </ul>
            )}
          </div>
        )}

        <Form {...form}>
          <form onSubmit={form.handleSubmit(submit(false))} className="space-y-5 py-2">
            {legacyNoBilingual && (
              <div className="flex gap-2 rounded-md bg-amber-50 border border-amber-200 p-3 text-xs text-amber-900">
                <Info className="w-4 h-4 shrink-0" />
                <span>
                  {ar ? "الاسم الأصلي: " : "Original name: "}<strong>{product!.name}</strong>.{" "}
                  {ar ? "لا توجد ترجمة محفوظة؛ أدخل الاسمين يدوياً ولن تتم تعبئتهما تلقائياً." : "No stored translation; enter both names manually. Nothing is auto-filled."}
                </span>
              </div>
            )}
            <section className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <FormItem>
                <FormLabel>{ar ? "الاسم بالعربية" : "Arabic name"} *</FormLabel>
                <Input dir="rtl" {...form.register("nameAr")} data-testid="input-name-ar" />
                <Msg name="nameAr" />
              </FormItem>
              <FormItem>
                <FormLabel>{ar ? "الاسم بالإنجليزية" : "English name"} *</FormLabel>
                <Input dir="ltr" {...form.register("nameEn")} data-testid="input-name-en" />
                <Msg name="nameEn" />
              </FormItem>
            </section>

            <section className="space-y-3">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                {ar ? "البيانات التجارية (اتركها فارغة إن كانت غير معروفة)" : "Commercial data (leave empty when unknown)"}
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <FormItem>
                  <FormLabel>SKU</FormLabel>
                  <Input dir="ltr" {...form.register("sku")} placeholder={ar ? "غير معروف" : "Unknown"} data-testid="input-sku" />
                </FormItem>
                <FormItem>
                  <FormLabel>{ar ? "الباركود (مختلف عن SKU)" : "Barcode (distinct from SKU)"}</FormLabel>
                  <Input dir="ltr" {...form.register("barcode")} placeholder={ar ? "غير معروف" : "Unknown"} data-testid="input-barcode" />
                </FormItem>
                <FormItem>
                  <FormLabel>{ar ? "رقم القطعة" : "Part number"}</FormLabel>
                  <Input dir="ltr" {...form.register("partNumber")} placeholder={ar ? "غير معروف" : "Unknown"} data-testid="input-part-number" />
                </FormItem>
                <FormItem>
                  <FormLabel>{ar ? "الشركة المصنّعة" : "Manufacturer"}</FormLabel>
                  <Input dir="ltr" {...form.register("productManufacturer")} placeholder={ar ? "غير معروف" : "Unknown"} data-testid="input-manufacturer" />
                </FormItem>
                <FormField control={form.control} name="currency" render={({ field }) => (
                  <FormItem>
                    <FormLabel>{ar ? "العملة" : "Currency"}</FormLabel>
                    <Select value={field.value} onValueChange={field.onChange}>
                      <FormControl><SelectTrigger dir={dir} data-testid="select-currency"><SelectValue /></SelectTrigger></FormControl>
                      <SelectContent>
                        <SelectItem value="unknown">{ar ? "غير معروف" : "Unknown"}</SelectItem>
                        <SelectItem value="SAR">SAR</SelectItem>
                      </SelectContent>
                    </Select>
                  </FormItem>
                )} />
                <FormItem>
                  <FormLabel>{ar ? "التكلفة" : "Cost"}</FormLabel>
                  <Input dir="ltr" inputMode="decimal" {...form.register("cost")} placeholder={ar ? "غير معروف" : "Unknown"} data-testid="input-cost" />
                  <Msg name="cost" />
                </FormItem>
                <FormItem>
                  <FormLabel>{ar ? "نسبة ضريبة القيمة المضافة" : "VAT rate"}</FormLabel>
                  <Input dir="ltr" inputMode="decimal" {...form.register("vatRate")} placeholder={ar ? "غير معروف" : "Unknown"} data-testid="input-vat-rate" />
                  <Msg name="vatRate" />
                </FormItem>
                <FormField control={form.control} name="priceTaxInclusion" render={({ field }) => (
                  <FormItem>
                    <FormLabel>{ar ? "السعر والضريبة" : "Price vs VAT"}</FormLabel>
                    <Select value={field.value} onValueChange={field.onChange} disabled={!product}>
                      <FormControl><SelectTrigger dir={dir} data-testid="select-tax-inclusion"><SelectValue /></SelectTrigger></FormControl>
                      <SelectContent>
                        <SelectItem value="unspecified">{ar ? "غير محدد" : "Unspecified"}</SelectItem>
                        <SelectItem value="inclusive">{ar ? "السعر شامل الضريبة" : "Price includes VAT"}</SelectItem>
                        <SelectItem value="exclusive">{ar ? "السعر غير شامل الضريبة" : "Price excludes VAT"}</SelectItem>
                      </SelectContent>
                    </Select>
                  </FormItem>
                )} />
                <FormItem className="sm:col-span-2">
                  <FormLabel>{ar ? "مراجعة هوية المنتج" : "Identity review"}</FormLabel>
                  <Input {...form.register("identityReview")} placeholder={ar ? "غير معروف" : "Unknown"} data-testid="input-identity-review" />
                </FormItem>
                <FormField control={form.control} name="categoryId" render={({ field }) => (
                  <FormItem>
                    <FormLabel>{ar ? "الفئة" : "Category"}</FormLabel>
                    <Select value={field.value} onValueChange={field.onChange}>
                      <FormControl><SelectTrigger dir={dir} data-testid="select-category"><SelectValue /></SelectTrigger></FormControl>
                      <SelectContent>
                        <SelectItem value={NONE}>{ar ? "غير محددة" : "Not set"}</SelectItem>
                        {categories?.map((c) => (
                          <SelectItem key={c.id} value={String(c.id)}>
                            {ar ? getCategoryDisplay(c.name).nameAr : getCategoryDisplay(c.name).nameEn}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </FormItem>
                )} />
                <FormItem>
                  <FormLabel>{ar ? "السعر (ريال)" : "Price (SAR)"}</FormLabel>
                  <Input dir="ltr" inputMode="decimal" {...form.register("price")} placeholder={ar ? "غير معروف" : "Unknown"} data-testid="input-price" />
                  <Msg name="price" />
                </FormItem>
                <FormItem>
                  <FormLabel>{ar ? "السعر قبل الخصم" : "Compare-at price"}</FormLabel>
                  <Input dir="ltr" inputMode="decimal" {...form.register("compareAtPrice")} data-testid="input-compare-price" />
                  <Msg name="compareAtPrice" />
                </FormItem>
                <FormItem>
                  <FormLabel>{ar ? "كمية المخزون" : "Stock quantity"}</FormLabel>
                  <Input dir="ltr" inputMode="numeric" {...form.register("stockQty")} placeholder={ar ? "غير معروف" : "Unknown"} data-testid="input-stock-qty" />
                  <Msg name="stockQty" />
                </FormItem>
                <FormField control={form.control} name="inStock" render={({ field }) => (
                  <FormItem>
                    <FormLabel>{ar ? "التوفر" : "Availability"}</FormLabel>
                    <Select value={field.value} onValueChange={field.onChange}>
                      <FormControl><SelectTrigger dir={dir} data-testid="select-in-stock"><SelectValue /></SelectTrigger></FormControl>
                      <SelectContent>
                        <SelectItem value="unknown">{ar ? "غير معروف" : "Unknown"}</SelectItem>
                        <SelectItem value="yes">{ar ? "متوفر" : "In stock"}</SelectItem>
                        <SelectItem value="no">{ar ? "غير متوفر" : "Out of stock"}</SelectItem>
                      </SelectContent>
                    </Select>
                  </FormItem>
                )} />
              </div>
              <FormItem>
                <FormLabel>{ar ? "الوصف (اختياري)" : "Description (optional)"}</FormLabel>
                <Textarea rows={3} {...form.register("description")} data-testid="input-description" />
              </FormItem>
              <FormField control={form.control} name="featured" render={({ field }) => (
                <FormItem className="flex items-center gap-2 space-y-0">
                  <FormControl><Switch checked={field.value} onCheckedChange={field.onChange} data-testid="switch-featured" /></FormControl>
                  <FormLabel className="font-normal">{ar ? "مميز بالرئيسية (عند النشر فقط)" : "Featured on homepage (only once published)"}</FormLabel>
                </FormItem>
              )} />
            </section>

            <section className="border rounded-md p-4 bg-secondary/10 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-semibold flex items-center gap-2"><ImageIcon className="w-4 h-4" /> {ar ? "معرض الصور" : "Image gallery"} <span className="text-xs text-muted-foreground font-normal">{fields.length}/8</span></h3>
                <Button type="button" variant="outline" size="sm" disabled={fields.length >= 8}
                  onClick={() => append({ url: "", primary: fields.length === 0, alt: "", publication: "published" })} data-testid="button-add-image">
                  <Plus className="w-4 h-4 me-2" /> {ar ? "إضافة رابط صورة" : "Add image URL"}
                </Button>
              </div>
              <p className="text-xs text-muted-foreground">
                {ar
                  ? "الصور عبر روابط فقط. لا يوجد تخزين ملفات دائم مهيأ؛ رفع الملفات يتطلب قراراً منفصلاً بشأن التخزين."
                  : "Images are URL-only. No persistent file storage is configured; uploads require a separate storage decision."}
              </p>
              {fields.length === 0 ? (
                <p className="text-sm text-muted-foreground text-center py-3" data-testid="text-no-images">{ar ? "لا توجد صور في المعرض" : "No gallery images"}</p>
              ) : (
                <div className="space-y-3">
                  {fields.map((f, index) => (
                    <div key={f.id} className="flex flex-col sm:flex-row gap-3 p-3 border bg-card rounded-md">
                      <div className="flex-1 space-y-2">
                        <FormField control={form.control} name={`images.${index}.url`} render={({ field }) => (
                          <FormItem>
                            <FormLabel className="text-xs">URL #{index + 1}</FormLabel>
                            <FormControl><Input placeholder="https://... | /product-images/rebuild/assets/..." dir="ltr" {...field} data-testid={`input-image-url-${index}`} /></FormControl>
                            <FormMessage />
                          </FormItem>
                        )} />
                        <FormField control={form.control} name={`images.${index}.alt`} render={({ field }) => (
                          <FormItem>
                            <FormLabel className="text-xs">{ar ? "النص البديل" : "Alt text"}</FormLabel>
                            <FormControl><Input value={field.value || ""} onChange={field.onChange} data-testid={`input-image-alt-${index}`} /></FormControl>
                          </FormItem>
                        )} />
                      </div>
                      <div className="flex sm:flex-col gap-2 items-center sm:items-stretch shrink-0">
                        <FormField control={form.control} name={`images.${index}.primary`} render={({ field }) => (
                          <FormItem className="flex items-center gap-2 space-y-0">
                            <FormControl>
                              <Switch checked={field.value} onCheckedChange={(c) => {
                                if (c) fields.forEach((_, i) => { if (i !== index) form.setValue(`images.${i}.primary`, false); });
                                field.onChange(c);
                              }} data-testid={`switch-image-primary-${index}`} />
                            </FormControl>
                            <FormLabel className="font-normal text-xs">{ar ? "رئيسية" : "Primary"}</FormLabel>
                          </FormItem>
                        )} />
                        <FormField control={form.control} name={`images.${index}.publication`} render={({ field }) => (
                          <Select value={field.value} onValueChange={field.onChange}>
                            <SelectTrigger className="h-8 text-xs" data-testid={`select-image-publication-${index}`}><SelectValue /></SelectTrigger>
                            <SelectContent>
                              <SelectItem value="published">{ar ? "منشورة" : "Published"}</SelectItem>
                              <SelectItem value="draft">{ar ? "مسودة" : "Draft"}</SelectItem>
                            </SelectContent>
                          </Select>
                        )} />
                        <div className="flex gap-1">
                          <Button type="button" variant="ghost" size="icon" className="h-8 w-8" disabled={index === 0} onClick={() => move(index, index - 1)}><ArrowUp className="w-4 h-4" /></Button>
                          <Button type="button" variant="ghost" size="icon" className="h-8 w-8" disabled={index === fields.length - 1} onClick={() => move(index, index + 1)}><ArrowDown className="w-4 h-4" /></Button>
                          <Button type="button" variant="ghost" size="icon" className="h-8 w-8 text-destructive" onClick={() => remove(index)} data-testid={`button-remove-image-${index}`}><Trash2 className="w-4 h-4" /></Button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
              {nonImageMedia.length > 0 && (
                <div className="rounded border border-dashed p-2 text-xs text-muted-foreground" data-testid="text-non-image-media">
                  {ar ? `${nonImageMedia.length} وسائط غير صورية (360/نموذج) محفوظة كما هي وتُرسل بعد الصور.` : `${nonImageMedia.length} non-image media item(s) (360/model) are preserved unchanged and kept after images.`}
                </div>
              )}
              <FormItem>
                <FormLabel className="text-xs">{ar ? "رابط الصورة القديم (imageUrl) - منفصل عن المعرض" : "Legacy image URL (imageUrl) - separate from gallery"}</FormLabel>
                <Input dir="ltr" placeholder="https://..." {...form.register("imageUrl")} data-testid="input-legacy-image-url" />
                <Msg name="imageUrl" />
              </FormItem>
            </section>

            <DialogFooter className="gap-2 pt-2">
              <Button variant="outline" type="button" onClick={() => onOpenChange(false)}>{t("common.cancel")}</Button>
              <Button type="submit" variant="secondary" disabled={busy} data-testid="button-save-draft">
                {busy ? t("common.loading") : product?.status === "published" ? (ar ? "حفظ" : "Save") : ar ? "حفظ كمسودة" : "Save as draft"}
              </Button>
              {product?.status !== "published" && (
                <Button type="button" disabled={busy} onClick={form.handleSubmit(submit(true))} data-testid="button-save-preview">
                  {ar ? "حفظ ثم معاينة" : "Save, then preview"}
                </Button>
              )}
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
