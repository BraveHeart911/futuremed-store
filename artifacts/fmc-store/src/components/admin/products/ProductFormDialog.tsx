import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { useForm, useFieldArray } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { useQueryClient } from "@tanstack/react-query";
import { useAdminCreateProduct, useAdminUpdateProduct, adminUploadProductMedia } from "@workspace/api-client-react";
import type { AdminProduct, Category, ProductMediaInput, ProductMedia } from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from "@/components/ui/dialog";
import { Form, FormControl, FormField, FormItem, FormMessage } from "@/components/ui/form";
import { Label as FormLabel } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Plus, Trash2, ArrowUp, ArrowDown, Image as ImageIcon, AlertTriangle, Info, Upload, RefreshCw, Box } from "lucide-react";
import { RiyalSymbol } from "@/lib/format";
import { useToast } from "@/hooks/use-toast";
import { useI18n } from "@/lib/i18n";
import { getCategoryDisplay } from "@/lib/categories";
import { invalidateProductData, missingLabel, parseServerError, sortedMedia, type ServerProblem } from "./product-admin-utils";

const ModelViewer = lazy(() => import("@/components/ModelViewer").then((m) => ({ default: m.ModelViewer })));
const IMAGE_ACCEPT = "image/jpeg,image/png,image/webp";
const MODEL_ACCEPT = ".glb,model/gltf-binary";

const NONE = "__none__";
const bundledImagePath = (value: string) =>
  /^\/product-images\/batch-1\/[a-z0-9-]+\.png$/.test(value) ||
  /^\/product-images\/rebuild\/assets\/[a-z0-9-]+\/\d{2}-(primary|gallery)\.webp$/.test(value) ||
  /^\/api\/media-files\/\d+$/.test(value);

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
  salesUnit: z.string(),
  packLabel: z.string(),
  packQuantity: optNum(true).refine(v => v === "" || Number(v) >= 1, "invalid"),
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
  categoryId: NONE, imageUrl: "", inStock: "unknown", stockQty: "", salesUnit: "", packLabel: "", packQuantity: "", featured: false, images: [],
};

function toValues(p: AdminProduct): Values {
  return {
    nameAr: p.nameAr ?? "",
    nameEn: p.nameEn ?? "",
    sku: p.sku ?? "",
    salesUnit: p.salesUnit ?? "",
    packLabel: p.packLabel ?? "",
    packQuantity: p.packQuantity == null ? "" : String(p.packQuantity),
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
  const [latest, setLatest] = useState<AdminProduct | null>(null);
  const [modelRemoved, setModelRemoved] = useState(false);
  const [modelPublication, setModelPublication] = useState<"draft" | "published" | null>(null);
  const [uploading, setUploading] = useState<string | null>(null);
  const imageInput = useRef<HTMLInputElement>(null);
  const modelInput = useRef<HTMLInputElement>(null);
  const replaceInput = useRef<HTMLInputElement>(null);
  const replaceIndex = useRef<number | null>(null);
  const busy = createM.isPending || updateM.isPending || uploading != null;

  const form = useForm<Values>({ resolver: zodResolver(schema), defaultValues: empty });
  const { fields, append, remove, move } = useFieldArray({ control: form.control, name: "images" });

  useEffect(() => {
    if (open) {
      form.reset(product ? toValues(product) : empty);
      setProblem(null);
      setLatest(null);
      setModelRemoved(false);
      setModelPublication(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, product?.id]);

  const nonImageMedia: ProductMedia[] = sortedMedia((latest ?? product)?.media)
    .filter((m) => m.type !== "image" && !(modelRemoved && m.type === "model"));
  const model = nonImageMedia.find((m) => m.type === "model") ?? null;

  /** Upload one file (stored as Draft media, admin-only until published). Returns the server copy of the product. */
  const upload = async (file: File, kind: "image" | "model"): Promise<AdminProduct | null> => {
    if (!product) return null;
    setUploading(kind);
    try {
      const saved = await adminUploadProductMedia(product.id, file, { filename: file.name });
      invalidateProductData(qc);
      return saved;
    } catch (e) {
      toast({ title: ar ? "تعذر رفع الملف" : "Upload failed", description: parseServerError(e).message, variant: "destructive" });
      return null;
    } finally {
      setUploading(null);
    }
  };

  const newImageUrls = (saved: AdminProduct) => {
    const known = new Set(form.getValues("images").map((i) => i.url));
    return sortedMedia(saved.media).filter((m) => m.type === "image" && !known.has(m.url));
  };

  const onPickImages = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    e.target.value = "";
    for (const f of files) {
      if (form.getValues("images").length >= 8) break;
      const saved = await upload(f, "image");
      if (!saved) break;
      setLatest(saved);
      newImageUrls(saved).forEach((m) => {
        const rows = form.getValues("images");
        // the legacy single image may have been copied into the gallery first; keep it as primary
        append({ url: m.url, primary: rows.length === 0 && m.primary, alt: m.alt ?? "", publication: m.publication === "draft" ? "draft" : "published" });
      });
    }
  };

  const onPickReplace = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    e.target.value = "";
    const index = replaceIndex.current;
    if (!f || index == null) return;
    const saved = await upload(f, "image");
    if (!saved) return;
    setLatest(saved);
    const fresh = newImageUrls(saved).find((m) => m.url.startsWith("/api/media-files/"));
    if (fresh) {
      form.setValue(`images.${index}.url`, fresh.url, { shouldDirty: true });
      form.setValue(`images.${index}.publication`, "draft", { shouldDirty: true });
      toast({ title: ar ? "استُبدلت الصورة — احفظ لتثبيت التغيير" : "Image replaced — save to keep the change" });
    }
  };

  const onPickModel = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f) return;
    const saved = await upload(f, "model");
    if (saved) { setLatest(saved); setModelRemoved(false); toast({ title: ar ? "تم رفع النموذج (مسودة)" : "Model uploaded (draft)" }); }
  };
  const legacyNoBilingual = !!product && (!product.nameAr || !product.nameEn);

  const submit = (preview: boolean) => (v: Values) => {
    setProblem(null);
    const imgs: ProductMediaInput[] = v.images.map((img, i) => ({
      type: "image", url: img.url.trim(), primary: img.primary, alt: img.alt || null, publication: img.publication, order: i,
    }));
    if (imgs.length && !imgs.some((m) => m.primary)) imgs[0].primary = true;
    const others: ProductMediaInput[] = nonImageMedia.map((m, i) => ({
      type: m.type, url: m.url, primary: false, alt: m.alt ?? null, poster: m.poster ?? null, publication: m.type === "model" && modelPublication ? modelPublication : m.publication, order: imgs.length + i,
    }));
    const data = {
      nameAr: v.nameAr.trim(),
      nameEn: v.nameEn.trim(),
      sku: v.sku.trim() || null,
      salesUnit: v.salesUnit.trim() || null,
      packLabel: v.packLabel.trim() || null,
      packQuantity: n(v.packQuantity),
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
      <DialogContent className="w-[calc(100vw-1rem)] max-w-[calc(100vw-1rem)] sm:max-w-[680px] max-h-[90vh] overflow-y-auto overflow-x-hidden">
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
              <p className="rounded-md border bg-secondary/30 p-3 text-sm" data-testid="text-catalog-requirements">
                {ar ? "للظهور: اسمان، فئة، صورة صالحة، وSKU أو باركود صالح وفريد. SKU اختياري مع باركود Smart Life. بيانات المصنّع ورقم القطعة والتكلفة اختيارية. السعر والضريبة والمخزون والتوفر متطلبات للشراء وليست للعرض؛ النشر يتطلب تأكيدك دائمًا." : "For catalog visibility: both names, category, valid image, and SKU or a valid unique barcode. SKU is optional with a Smart Life barcode. Manufacturer, part number and cost are optional. Price, tax, stock and availability are purchasing requirements, not display requirements. Publishing always requires your confirmation."}
              </p>
              <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                {ar ? "البيانات التجارية (اتركها فارغة إن كانت غير معروفة)" : "Commercial data (leave empty when unknown)"}
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <FormItem>
                  <FormLabel>{ar ? "SKU (اختياري مع باركود صالح)" : "SKU (optional with a valid barcode)"}</FormLabel>
                  <Input dir="ltr" {...form.register("sku")} placeholder={ar ? "غير معروف" : "Unknown"} data-testid="input-sku" />
                </FormItem>
                <FormItem>
                  <FormLabel>{ar ? "الباركود (مختلف عن SKU)" : "Barcode (distinct from SKU)"}</FormLabel>
                  <Input dir="ltr" {...form.register("barcode")} placeholder={ar ? "غير معروف" : "Unknown"} data-testid="input-barcode" />
                </FormItem>
                <FormItem>
                  <FormLabel>{ar ? "رقم القطعة (اختياري)" : "Part number (optional)"}</FormLabel>
                  <Input dir="ltr" {...form.register("partNumber")} placeholder={ar ? "غير معروف" : "Unknown"} data-testid="input-part-number" />
                </FormItem>
                <FormItem>
                  <FormLabel>{ar ? "الشركة المصنّعة (اختياري)" : "Manufacturer (optional)"}</FormLabel>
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
                  <FormLabel>{ar ? "التكلفة (اختياري)" : "Cost (optional)"}</FormLabel>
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
                  <FormLabel className="inline-flex items-center gap-1">{ar ? "السعر قبل الضريبة" : "Price excl. VAT"} (<RiyalSymbol />)</FormLabel>
                  <Input dir="ltr" inputMode="decimal" {...form.register("price")} placeholder={ar ? "غير معروف" : "Unknown"} data-testid="input-price" />
                  <Msg name="price" />
                </FormItem>
                <FormItem>
                  <FormLabel>{ar ? "السعر قبل الخصم" : "Compare-at price"}</FormLabel>
                  <Input dir="ltr" inputMode="decimal" {...form.register("compareAtPrice")} data-testid="input-compare-price" />
                  <Msg name="compareAtPrice" />
                </FormItem>
                <FormItem>
                  <FormLabel>{ar ? "كمية المخزون بوحدة الحساب المحددة" : "Stock quantity in the stated accounting unit"}</FormLabel>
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
              <div className="rounded-md border p-3 space-y-3" data-testid="section-packaging">
                <h4 className="font-medium text-sm">{ar ? "التعبئة ووحدات حساب الكمية" : "Packaging and quantity accounting"}</h4>
                <p className="text-xs text-muted-foreground">{ar ? "القطعة ليست علبة أو حزمة بيع. أدخل الكمية بوحدة الحساب المحفوظة فقط. عدد محتويات العبوة معلومة مستقلة ولا يُحوّل الكمية أو السعر تلقائيًا. إن لم تتأكد من الوحدة أو المخزون فاتركها غير معروفة." : "An individual item is not a box or sales pack. Enter stock only in the saved accounting unit. Pack contents are separate information and never automatically convert quantities or prices. Leave unit/stock unknown until confirmed."}</p>
                <div className="grid gap-3 sm:grid-cols-3">
                  <FormItem>
                    <FormLabel>{ar ? "وحدة الحساب: قطعة / علبة / حزمة" : "Accounting unit: item / box / pack"}</FormLabel>
                    <Input {...form.register("salesUnit")} data-testid="input-sales-unit" placeholder={ar ? "غير معروفة" : "Unknown"} />
                  </FormItem>
                  <FormItem>
                    <FormLabel>{ar ? "وصف التعبئة" : "Packaging label"}</FormLabel>
                    <Input {...form.register("packLabel")} data-testid="input-pack-label" placeholder="Box of 12" />
                  </FormItem>
                  <FormItem>
                    <FormLabel>{ar ? "عدد القطع في العبوة" : "Items per box / pack"}</FormLabel>
                    <Input {...form.register("packQuantity")} dir="ltr" inputMode="numeric" data-testid="input-pack-quantity" placeholder={ar ? "غير معروف" : "Unknown"} />
                    <Msg name="packQuantity" />
                  </FormItem>
                </div>
                {(product?.variants ?? []).some(v => v.active) && <p className="text-xs text-amber-800">{ar ? "للمنتج عبوات متعددة؛ محتويات كل عبوة وباركودها وسعرها مستقلة. المخزون هنا مشترك على مستوى المنتج، وليس رصيدًا منفصلًا لكل عبوة؛ لا تجمع القطع والعبوات كوحدة واحدة." : "This product has multiple sales packs, each with its own contents, barcode and price. Stock here is shared at product level, not a separate balance per pack; do not combine items and packs as one unit."}</p>}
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

            <section className="min-w-0 border rounded-md p-3 sm:p-4 bg-secondary/10 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-semibold flex items-center gap-2"><ImageIcon className="w-4 h-4" /> {ar ? "معرض الصور" : "Image gallery"} <span className="text-xs text-muted-foreground font-normal">{fields.length}/8</span></h3>
                <div className="flex flex-wrap gap-2">
                  <Button type="button" size="sm" disabled={!product || fields.length >= 8 || uploading != null}
                    onClick={() => imageInput.current?.click()} data-testid="button-upload-image">
                    <Upload className="w-4 h-4 me-2" /> {uploading === "image" ? (ar ? "جارٍ الرفع…" : "Uploading…") : ar ? "رفع صور" : "Upload images"}
                  </Button>
                  <Button type="button" variant="outline" size="sm" disabled={fields.length >= 8}
                    onClick={() => append({ url: "", primary: fields.length === 0, alt: "", publication: "published" })} data-testid="button-add-image">
                    <Plus className="w-4 h-4 me-2" /> {ar ? "رابط صورة" : "Image URL"}
                  </Button>
                </div>
                <input ref={imageInput} type="file" accept={IMAGE_ACCEPT} multiple hidden onChange={onPickImages} data-testid="input-upload-image" />
                <input ref={replaceInput} type="file" accept={IMAGE_ACCEPT} hidden onChange={onPickReplace} data-testid="input-replace-image" />
              </div>
              <p className="text-xs text-muted-foreground">
                {!product
                  ? (ar ? "احفظ المسودة أولًا ثم افتحها لرفع الصور والنموذج ثلاثي الأبعاد." : "Save the draft first, then reopen it to upload images and a 3D model.")
                  : ar
                    ? "JPEG/PNG/WebP حتى 8MB. الملفات المرفوعة تبقى مسودة ولا تظهر للعامة حتى تنشرها مع المنتج. الترتيب والصورة الرئيسية والحذف تُحفظ عند الضغط على حفظ."
                    : "JPEG/PNG/WebP up to 8 MB. Uploaded files stay draft and are never public until published with the product. Order, primary and removals apply when you save."}
              </p>
              {fields.length === 0 ? (
                <p className="text-sm text-muted-foreground text-center py-3" data-testid="text-no-images">{ar ? "لا توجد صور في المعرض" : "No gallery images"}</p>
              ) : (
                <div className="space-y-3">
                  {fields.map((f, index) => (
                    <div key={f.id} className={`flex min-w-0 flex-col gap-3 rounded-xl border bg-card p-3 sm:flex-row ${form.watch(`images.${index}.primary`) ? "border-primary ring-1 ring-primary/40" : ""}`} data-testid={`row-image-${index}`}>
                      {/* Owner-facing layout: big preview, order number, main-image badge; the file link sits under "Advanced". */}
                      <div className="relative h-28 w-28 shrink-0 overflow-hidden rounded-lg border bg-white">
                        {form.watch(`images.${index}.url`) ? (
                          <img src={form.watch(`images.${index}.url`)} alt="" className="h-full w-full object-contain" loading="lazy" data-testid={`img-preview-${index}`} />
                        ) : <span className="grid h-full place-items-center text-[10px] text-muted-foreground">{ar ? "لا معاينة" : "No preview"}</span>}
                        <span className="absolute top-1 start-1 grid h-5 min-w-5 place-items-center rounded bg-black/60 px-1 text-[10px] font-semibold text-white">{index + 1}</span>
                        {form.watch(`images.${index}.primary`) && <span className="absolute inset-x-0 bottom-0 bg-primary py-0.5 text-center text-[10px] font-semibold text-primary-foreground">{ar ? "الصورة الرئيسية" : "Main image"}</span>}
                      </div>
                      <div className="min-w-0 flex-1 space-y-2">
                        <FormField control={form.control} name={`images.${index}.alt`} render={({ field }) => (
                          <FormItem>
                            <FormLabel className="text-xs">{ar ? "وصف الصورة (للقارئات وللبحث)" : "Image description (screen readers and search)"}</FormLabel>
                            <FormControl><Input value={field.value || ""} onChange={field.onChange} data-testid={`input-image-alt-${index}`} /></FormControl>
                          </FormItem>
                        )} />
                        <details className="group/adv text-xs" open={!form.watch(`images.${index}.url`)}>
                          <summary className="cursor-pointer select-none text-muted-foreground hover:text-foreground">{ar ? "رابط الملف (متقدم)" : "File link (advanced)"}</summary>
                          <FormField control={form.control} name={`images.${index}.url`} render={({ field }) => (
                            <FormItem className="mt-1.5">
                              <FormLabel className="sr-only">URL #{index + 1}</FormLabel>
                              <FormControl><Input placeholder="https://... | /product-images/rebuild/assets/..." dir="ltr" {...field} data-testid={`input-image-url-${index}`} /></FormControl>
                              <FormMessage />
                            </FormItem>
                          )} />
                        </details>
                      </div>
                      <div className="flex shrink-0 flex-wrap items-center gap-2 sm:w-44 sm:flex-col sm:items-stretch">
                        <FormField control={form.control} name={`images.${index}.primary`} render={({ field }) => (
                          <FormItem className="flex items-center gap-2 space-y-0">
                            <FormControl>
                              <Switch checked={field.value} onCheckedChange={(c) => {
                                if (c) fields.forEach((_, i) => { if (i !== index) form.setValue(`images.${i}.primary`, false); });
                                field.onChange(c);
                              }} data-testid={`switch-image-primary-${index}`} />
                            </FormControl>
                            <FormLabel className="text-xs font-normal">{ar ? "الصورة الرئيسية" : "Main image"}</FormLabel>
                          </FormItem>
                        )} />
                        <FormField control={form.control} name={`images.${index}.publication`} render={({ field }) => (
                          <Select value={field.value} onValueChange={field.onChange}>
                            <SelectTrigger className="h-9 text-xs" data-testid={`select-image-publication-${index}`}><SelectValue /></SelectTrigger>
                            <SelectContent>
                              <SelectItem value="published">{ar ? "تظهر للعملاء بعد النشر" : "Shown once published"}</SelectItem>
                              <SelectItem value="draft">{ar ? "مخفية (مسودة)" : "Hidden (draft)"}</SelectItem>
                            </SelectContent>
                          </Select>
                        )} />
                        <div className="flex gap-1">
                          <Button type="button" variant="outline" size="icon" className="h-9 w-9" disabled={index === 0} onClick={() => move(index, index - 1)} title={ar ? "تقديم" : "Move earlier"} aria-label={ar ? "تقديم الصورة" : "Move image earlier"} data-testid={`button-image-up-${index}`}><ArrowUp className="w-4 h-4" /></Button>
                          <Button type="button" variant="outline" size="icon" className="h-9 w-9" disabled={index === fields.length - 1} onClick={() => move(index, index + 1)} title={ar ? "تأخير" : "Move later"} aria-label={ar ? "تأخير الصورة" : "Move image later"} data-testid={`button-image-down-${index}`}><ArrowDown className="w-4 h-4" /></Button>
                          <Button type="button" variant="outline" size="icon" className="h-9 w-9" disabled={!product || uploading != null} title={ar ? "استبدال" : "Replace"} aria-label={ar ? "استبدال الصورة" : "Replace image"}
                            onClick={() => { replaceIndex.current = index; replaceInput.current?.click(); }} data-testid={`button-replace-image-${index}`}><RefreshCw className="w-4 h-4" /></Button>
                          <Button type="button" variant="outline" size="icon" className="h-9 w-9 text-destructive" onClick={() => remove(index)} title={ar ? "حذف" : "Remove"} aria-label={ar ? "حذف الصورة" : "Remove image"} data-testid={`button-remove-image-${index}`}><Trash2 className="w-4 h-4" /></Button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
              <div className="rounded-md border bg-card p-3 space-y-2" data-testid="section-model">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="flex items-center gap-2 text-sm font-medium"><Box className="w-4 h-4" />{ar ? "نموذج ثلاثي الأبعاد (اختياري)" : "3D model (optional)"}</p>
                  <div className="flex gap-2">
                    <Button type="button" variant="outline" size="sm" disabled={!product || uploading != null} onClick={() => modelInput.current?.click()} data-testid="button-upload-model">
                      <Upload className="w-4 h-4 me-2" />{uploading === "model" ? (ar ? "جارٍ الرفع…" : "Uploading…") : model ? (ar ? "استبدال GLB" : "Replace GLB") : (ar ? "رفع GLB" : "Upload GLB")}
                    </Button>
                    {model && (
                      <Button type="button" variant="ghost" size="sm" className="text-destructive" onClick={() => setModelRemoved(true)} data-testid="button-remove-model">
                        <Trash2 className="w-4 h-4 me-1" />{ar ? "إزالة" : "Remove"}
                      </Button>
                    )}
                  </div>
                  <input ref={modelInput} type="file" accept={MODEL_ACCEPT} hidden onChange={onPickModel} data-testid="input-upload-model" />
                </div>
                <p className="text-xs text-muted-foreground">{ar ? "ملف GLB مستقل (glTF 2.0) حتى 20MB، بلا روابط خارجية أو ضغط Draco. يظهر للعميل فقط بعد نشره، مع صورة بديلة ثنائية الأبعاد." : "Self-contained GLB (glTF 2.0) up to 20 MB, no external links or Draco compression. Customers see it only once published, with a 2D fallback."}</p>
                {model && (
                  <Suspense fallback={<div className="h-56 rounded-xl bg-muted animate-pulse" />}>
                    <ModelViewer src={model.url} alt={model.alt ?? "3D"} fallback={form.watch("images.0.url") || null} className="h-56 border" />
                  </Suspense>
                )}
                {model && !modelRemoved && (
                  <label className="flex items-center gap-2 text-xs">
                    <span>{ar ? "ظهور النموذج" : "Model visibility"}</span>
                    <Select value={modelPublication ?? (model.publication === "published" ? "published" : "draft")} onValueChange={(v) => setModelPublication(v as "draft" | "published")}>
                      <SelectTrigger className="h-8 w-40 text-xs" data-testid="select-model-publication"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="draft">{ar ? "مسودة (للمشرفين)" : "Draft (admins)"}</SelectItem>
                        <SelectItem value="published">{ar ? "منشور مع المنتج" : "Published with product"}</SelectItem>
                      </SelectContent>
                    </Select>
                  </label>
                )}
                {modelRemoved && <p className="text-[11px] text-amber-700" data-testid="text-model-removed">{ar ? "ستُزال عند الحفظ." : "Will be removed when you save."}</p>}
              </div>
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
