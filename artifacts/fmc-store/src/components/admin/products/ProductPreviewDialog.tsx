import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useAdminPublishProduct } from "@workspace/api-client-react";
import type { AdminProduct } from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from "@/components/ui/dialog";
import { ShoppingCart, Lock, AlertTriangle, CheckCircle2 } from "lucide-react";
import { formatSAR } from "@/lib/format";
import { PackSelector } from "@/components/PackSelector";
import { ProductGallery } from "@/components/ProductGallery";
import { useToast } from "@/hooks/use-toast";
import { useI18n } from "@/lib/i18n";
import { getCategoryDisplay } from "@/lib/categories";
import { invalidateProductData, missingLabel, parseServerError, sortedMedia, type ServerProblem } from "./product-admin-utils";

type LoadState = "loading" | "ok" | "error";

interface Props {
  product: AdminProduct | null;
  onClose: () => void;
}

export function ProductPreviewDialog({ product, onClose }: Props) {
  const { lang, t } = useI18n();
  const ar = lang === "ar";
  const qc = useQueryClient();
  const { toast } = useToast();
  const publishM = useAdminPublishProduct();
  const [problem, setProblem] = useState<ServerProblem | null>(null);
  const [loads, setLoads] = useState<Record<string, LoadState>>({});
  const [packId, setPackId] = useState<number | null>(null);

  useEffect(() => { setProblem(null); setLoads({}); setPackId(null); }, [product?.id]);

  if (!product) return null;
  const p = product;

  const images = sortedMedia(p.media).filter((m) => m.type === "image" && m.publication === "published").sort((a, b) => Number(b.primary) - Number(a.primary));
  const draftImages = sortedMedia(p.media).filter((m) => m.type === "image" && m.publication === "draft").length;
  const urls = images.length ? images.map((m) => ({ url: m.url, alt: m.alt, primary: m.primary })) : p.imageUrl ? [{ url: p.imageUrl, alt: null, primary: true, legacy: true }] : [];
  const anyImageError = urls.some((u) => loads[u.url] === "error");
  const allLoaded = urls.length > 0 && urls.every((u) => loads[u.url] === "ok");
  const missing = problem?.missingFields.length ? problem.missingFields : p.missingFields;
  const isDraft = p.status === "draft";
  const canPublish = isDraft && p.readyToPublish && allLoaded && !anyImageError && !publishM.isPending;

  const unknown = (k: string) => (
    <span className="text-amber-700 italic" data-testid={`text-missing-${k}`}>{ar ? "مفقود" : "Missing"}: {missingLabel(k, lang)}</span>
  );

  const confirm = () => {
    setProblem(null);
    publishM.mutate({ id: p.id }, {
      onSuccess: () => {
        invalidateProductData(qc);
        toast({ title: ar ? "تم النشر" : "Published", description: ar ? "المنتج متاح الآن للعامة." : "The product is now publicly visible." });
        onClose();
      },
      onError: (e) => setProblem(parseServerError(e)),
    });
  };

  const packs = (p.variants ?? []).filter((v) => v.active);
  const pack = packs.find((v) => v.id === packId) ?? null;
  const taxLabel = (v: string) => v === "inclusive" ? (ar ? "شامل الضريبة" : "VAT inclusive") : v === "exclusive" ? (ar ? "غير شامل الضريبة" : "VAT exclusive") : (ar ? "غير محدد" : "Unspecified");

  const category = p.categoryId == null ? null : ar ? getCategoryDisplay(p.categoryName).nameAr : getCategoryDisplay(p.categoryName).nameEn;

  return (
    <Dialog open={!!product} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-[760px] max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex flex-wrap items-center gap-2">
            {ar ? "معاينة قبل النشر" : "Preview before publishing"}
            {isDraft ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 text-amber-900 px-2.5 py-0.5 text-xs font-semibold" data-testid="status-preview-draft">
                <Lock className="w-3 h-3" /> {ar ? "مسودة - غير متاحة للعامة" : "Draft - no public access"}
              </span>
            ) : (
              <span className="rounded-full bg-emerald-100 text-emerald-900 px-2.5 py-0.5 text-xs font-semibold">{ar ? "منشور" : "Published"}</span>
            )}
          </DialogTitle>
          <DialogDescription>
            {ar ? "هذه المعاينة تعرض آخر حالة محفوظة على الخادم، وليس تعديلات غير محفوظة." : "This preview shows the last saved server state, not unsaved edits."}
          </DialogDescription>
        </DialogHeader>

        <div className="grid gap-6 md:grid-cols-[1fr_1.1fr]">
          <div className="space-y-2">
            <ProductGallery product={p} name={(ar ? p.nameAr : p.nameEn) || p.name} includeDrafts compact
              onImageStatus={(url, state) => setLoads(s => s[url] === state ? s : ({ ...s, [url]: state }))} />
            {draftImages > 0 && <p className="text-xs text-muted-foreground">{ar ? `${draftImages} صورة مسودة للمشرف فقط، لا تظهر للعامة` : `${draftImages} draft image(s) visible to admins only`}</p>}
          </div>

          <div className="space-y-4">
            <div>
              <p className="text-xl font-semibold" dir="rtl" data-testid="text-preview-name-ar">{p.nameAr || unknown("nameAr")}</p>
              <p className="text-lg text-muted-foreground" dir="ltr" data-testid="text-preview-name-en">{p.nameEn || unknown("nameEn")}</p>
            </div>
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-sm">
              <dt className="text-muted-foreground">{t("product.price")}</dt>
              <dd className="font-semibold text-primary" data-testid="text-preview-price">{packs.length ? (pack?.price != null ? formatSAR(pack.price) : <span className="text-muted-foreground font-normal">{ar ? "اختر عبوة" : "Select a pack"}</span>) : p.price == null ? unknown("price") : formatSAR(p.price)}{p.compareAtPrice != null && <span className="ms-2 text-xs line-through text-muted-foreground">{formatSAR(p.compareAtPrice)}</span>}</dd>
              <dt className="text-muted-foreground">SKU</dt>
              <dd className="font-mono" dir="ltr">{p.sku || <span className="text-muted-foreground">{ar ? "اختياري مع باركود صالح" : "Optional with a valid barcode"}</span>}</dd>
              <dt className="text-muted-foreground">{ar ? "الباركود" : "Barcode"}</dt>
              <dd className="font-mono" dir="ltr" data-testid="text-preview-barcode">{pack ? pack.barcode : p.barcode || <span className="text-muted-foreground italic">{ar ? "غير معروف" : "Unknown"}</span>}</dd>
              <dt className="text-muted-foreground">{ar ? "رقم القطعة" : "Part number"}</dt>
              <dd className="font-mono" dir="ltr">{p.partNumber || <span className="text-muted-foreground italic">{ar ? "غير معروف" : "Unknown"}</span>}</dd>
              <dt className="text-muted-foreground">{ar ? "المصنّع" : "Manufacturer"}</dt>
              <dd>{p.productManufacturer || <span className="text-muted-foreground italic">{ar ? "غير معروف" : "Unknown"}</span>}</dd>
              <dt className="text-muted-foreground">{ar ? "العملة" : "Currency"}</dt>
              <dd dir="ltr" className="text-start">{p.currency || <span className="text-muted-foreground italic">{ar ? "غير معروف" : "Unknown"}</span>}</dd>
              <dt className="text-muted-foreground">{ar ? "التكلفة" : "Cost"}</dt>
              <dd dir="ltr" className="text-start">{p.cost == null ? <span className="text-muted-foreground italic">{ar ? "غير معروف" : "Unknown"}</span> : formatSAR(p.cost)}</dd>
              <dt className="text-muted-foreground">{ar ? "ضريبة القيمة المضافة" : "VAT rate"}</dt>
              <dd dir="ltr" className="text-start">{pack ? (pack.vatRate == null ? (ar ? "غير معروف" : "Unknown") : `${pack.vatRate}%`) : p.vatRate == null ? <span className="text-muted-foreground italic">{ar ? "غير معروف" : "Unknown"}</span> : p.vatRate}</dd>
              <dt className="text-muted-foreground">{ar ? "معاملة الضريبة" : "Tax treatment"}</dt>
              <dd data-testid="text-preview-tax">{taxLabel(pack?.priceTaxInclusion === "inclusive" || pack?.priceTaxInclusion === "exclusive" ? pack.priceTaxInclusion : p.priceTaxInclusion ?? "unspecified")}</dd>
              {pack && <>
                <dt className="text-muted-foreground">{ar ? "وحدة البيع" : "Sales unit"}</dt>
                <dd>{pack.salesUnit ?? "—"} · {pack.packQuantity ?? "—"}</dd>
                <dt className="text-muted-foreground">{ar ? "قابلة للبيع" : "Saleable"}</dt>
                <dd>{pack.availableForSale == null ? <span className="text-amber-700 italic">{ar ? "غير معروف" : "Unknown"}</span> : pack.availableForSale ? (ar ? "نعم" : "Yes") : (ar ? "لا" : "No")}</dd>
              </>}
              {!pack && <>
                <dt className="text-muted-foreground">{ar ? "التعبئة" : "Packaging"}</dt>
                <dd data-testid="text-preview-packaging">{p.packLabel || (ar ? "غير معروفة" : "Unknown")}{p.packQuantity != null && ` · ${p.packQuantity}`}</dd>
                <dt className="text-muted-foreground">{ar ? "وحدة حساب الكمية" : "Quantity accounting unit"}</dt>
                <dd>{p.salesUnit || (ar ? "غير معروفة" : "Unknown")}</dd>
              </>}
              <dt className="text-muted-foreground">{ar ? "مراجعة الهوية" : "Identity review"}</dt>
              <dd>{p.identityReview || <span className="text-muted-foreground italic">{ar ? "غير معروف" : "Unknown"}</span>}</dd>
              <dt className="text-muted-foreground">{ar ? "الفئة" : "Category"}</dt>
              <dd>{category ?? unknown("categoryId")}</dd>
              <dt className="text-muted-foreground">{ar ? "التوفر" : "Availability"}</dt>
              <dd>{p.inStock == null || p.stockQty == null ? <span className="text-amber-700">{ar ? "غير معروف — الشراء معطل" : "Unknown — purchasing disabled"}</span> : p.inStock ? (ar ? "متوفر" : "In stock") : (ar ? "غير متوفر" : "Out of stock")}</dd>
              <dt className="text-muted-foreground">{ar ? "الكمية" : "Quantity"}</dt>
              <dd dir="ltr" className="text-start">{p.stockQty == null ? unknown("stockQty") : p.stockQty}</dd>
            </dl>
            {p.description && <p className="text-sm whitespace-pre-line">{p.description}</p>}
            {packs.length > 0 && <PackSelector inspectOnly packs={packs.map((v) => ({ id: v.id, packLabel: v.packLabel, price: v.price, available: v.availableForSale === true && v.price != null }))} value={packId} onChange={setPackId} lang={lang} />}
            <Button disabled className="w-full" data-testid="button-preview-cart-disabled">
              <ShoppingCart className="w-4 h-4 me-2" /> {packs.length && !pack ? (ar ? "اختر عبوة أولًا — السلة معطلة في المعاينة" : "Select a pack first — cart disabled in preview") : (ar ? "السلة معطلة في المعاينة" : "Cart disabled in preview")}
            </Button>
          </div>
        </div>

        {(missing.length > 0 || problem || anyImageError) && (
          <div className="rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950" data-testid="status-preview-blockers">
            <div className="flex items-center gap-2 font-medium"><AlertTriangle className="w-4 h-4" />{problem?.message ?? (ar ? "متطلبات الظهور في الكتالوج" : "Catalog visibility requirements")}</div>
            <ul className="mt-2 flex flex-wrap gap-1.5">
              {missing.map((f) => <li key={f} className="rounded bg-amber-200/60 px-2 py-0.5 text-xs">{missingLabel(f, lang)}</li>)}
              {anyImageError && <li className="rounded bg-destructive/10 text-destructive px-2 py-0.5 text-xs">{ar ? "صورة لا يمكن تحميلها" : "Unreachable image"}</li>}
            </ul>
          </div>
        )}
        <div className="rounded-md border p-3 text-sm space-y-2" data-testid="status-purchase-readiness">
          <p className="font-medium">{ar ? "جاهزية الشراء — منفصلة عن النشر" : "Purchasing readiness — separate from publication"}</p>
          <p className="text-muted-foreground">{ar ? "يمكن نشر المنتج للعرض بعد استيفاء متطلبات الكتالوج، لكن الشراء يتطلب سعرًا وضريبة ومخزونًا وتوفرًا مؤكدة. تبقى السلة معطلة في المعاينة دائمًا." : "A product may be explicitly published for display once catalog requirements are met. Purchasing requires confirmed price, tax, stock and availability. Preview carts are always disabled."}</p>
          {(p.purchaseMissingFields ?? []).length > 0 && <ul className="flex flex-wrap gap-1.5">{p.purchaseMissingFields!.map(f => <li key={f} className="rounded bg-amber-100 px-2 py-0.5 text-xs">{missingLabel(f, lang)}</li>)}</ul>}
        </div>
        {isDraft && canPublish && (
          <p className="flex items-center gap-2 text-sm text-emerald-800"><CheckCircle2 className="w-4 h-4" />{ar ? "جاهز. سيبقى مسودة حتى تؤكد." : "Ready. It stays a draft until you confirm."}</p>
        )}

        <DialogFooter className="gap-2">
          <Button variant="outline" onClick={onClose} data-testid="button-preview-close">{ar ? "إبقاء كمسودة" : isDraft ? "Keep as draft" : t("common.cancel")}</Button>
          {isDraft && (
            <Button onClick={confirm} disabled={!canPublish} data-testid="button-confirm-publish">
              {publishM.isPending ? t("common.loading") : ar ? "تأكيد النشر" : "Confirm publish"}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
