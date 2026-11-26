import { useMemo, useState } from "react";
import {
  useAdminListProducts,
  useAdminDeleteProduct,
  useAdminUnpublishProduct,
  useAdminArchiveProduct,
  useAdminRestoreProduct,
  useListCategories,
} from "@workspace/api-client-react";
import type { AdminProduct } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Plus, Edit, Trash2, Search, Eye, EyeOff, Archive, ArchiveRestore, Tag } from "lucide-react";
import { formatSAR } from "@/lib/format";
import { useToast } from "@/hooks/use-toast";
import { useI18n } from "@/lib/i18n";
import { getCategoryDisplay } from "@/lib/categories";
import { ProductFormDialog } from "@/components/admin/products/ProductFormDialog";
import { ProductPreviewDialog } from "@/components/admin/products/ProductPreviewDialog";
import { PriceDialog } from "@/components/admin/products/PriceDialog";
import {
  adminPrimaryImage, completeness, displayName, invalidateProductData, missingLabel, parseServerError,
} from "@/components/admin/products/product-admin-utils";

type Filter = "all" | "draft" | "published" | "archived";

export default function AdminProducts() {
  const { lang, t, dir } = useI18n();
  const ar = lang === "ar";
  const qc = useQueryClient();
  const { toast } = useToast();

  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<AdminProduct | null>(null);
  const [previewing, setPreviewing] = useState<AdminProduct | null>(null);
  const [toDelete, setToDelete] = useState<AdminProduct | null>(null);
  const [toUnpublish, setToUnpublish] = useState<AdminProduct | null>(null);
  const [toArchive, setToArchive] = useState<AdminProduct | null>(null);
  const [pricing, setPricing] = useState<AdminProduct | null>(null);
  const [brokenThumbs, setBrokenThumbs] = useState<Record<number, boolean>>({});

  const { data: products, isLoading, isError, refetch } = useAdminListProducts();
  const { data: categories } = useListCategories();
  const deleteM = useAdminDeleteProduct();
  const unpublishM = useAdminUnpublishProduct();
  const archiveM = useAdminArchiveProduct();
  const restoreM = useAdminRestoreProduct();

  const counts = useMemo(() => ({
    all: products?.filter((p) => p.status !== "archived").length ?? 0,
    archived: products?.filter((p) => p.status === "archived").length ?? 0,
    draft: products?.filter((p) => p.status === "draft").length ?? 0,
    published: products?.filter((p) => p.status === "published").length ?? 0,
  }), [products]);

  const filtered = useMemo(() => {
    const q = search.toLowerCase();
    return (products ?? []).filter((p) =>
      (filter === "all" ? p.status !== "archived" : p.status === filter) &&
      [p.name, p.nameAr, p.nameEn, p.sku, p.barcode, ...(p.variants ?? []).map(v => v.barcode)].some((v) => (v ?? "").toLowerCase().includes(q)));
  }, [products, search, filter]);

  const confirmDelete = () => {
    if (!toDelete) return;
    deleteM.mutate({ id: toDelete.id }, {
      onSuccess: () => { invalidateProductData(qc); setToDelete(null); toast({ title: ar ? "تم الحذف" : "Deleted" }); },
      onError: (e) => toast({ title: t("common.error"), description: parseServerError(e).message, variant: "destructive" }),
    });
  };

  const confirmUnpublish = () => {
    if (!toUnpublish) return;
    unpublishM.mutate({ id: toUnpublish.id }, {
      onSuccess: () => { invalidateProductData(qc); setToUnpublish(null); toast({ title: ar ? "أُعيد إلى مسودة" : "Moved back to draft" }); },
      onError: (e) => toast({ title: t("common.error"), description: parseServerError(e).message, variant: "destructive" }),
    });
  };

  const confirmArchive = () => {
    if (!toArchive) return;
    archiveM.mutate({ id: toArchive.id }, {
      onSuccess: () => { invalidateProductData(qc); setToArchive(null); toast({ title: ar ? "تمت الأرشفة" : "Archived" }); },
      onError: (e) => toast({ title: t("common.error"), description: parseServerError(e).message, variant: "destructive" }),
    });
  };

  const restore = (p: AdminProduct) => {
    restoreM.mutate({ id: p.id }, {
      onSuccess: () => { invalidateProductData(qc); toast({ title: ar ? "أُعيد كمسودة" : "Restored as draft" }); },
      onError: (e) => toast({ title: t("common.error"), description: parseServerError(e).message, variant: "destructive" }),
    });
  };

  const tabs: { key: Filter; label: string }[] = [
    { key: "all", label: ar ? "الكل" : "All" },
    { key: "draft", label: ar ? "مسودات" : "Drafts" },
    { key: "published", label: ar ? "منشورة" : "Published" },
    { key: "archived", label: ar ? "مؤرشفة" : "Archived" },
  ];

  const missingText = <span className="text-amber-700 text-xs italic">{ar ? "غير معروف" : "Unknown"}</span>;

  return (
    <div className="min-w-0 space-y-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">{t("admin.products")}</h1>
          <p className="text-sm text-muted-foreground mt-1">
            {ar ? "المسودات غير مرئية للعامة. النشر يتطلب معاينة وتأكيداً." : "Drafts are never public. Publishing requires preview and confirmation."}
          </p>
        </div>
        <Button onClick={() => { setEditing(null); setFormOpen(true); }} className="shrink-0" data-testid="button-create-product">
          <Plus className="w-4 h-4 me-2" /> {ar ? "مسودة جديدة" : "New draft"}
        </Button>
      </div>

      <div className="flex flex-col md:flex-row md:items-center gap-3">
        <div role="tablist" className="inline-flex max-w-full overflow-x-auto rounded-md border bg-card p-1">
          {tabs.map((tb) => (
            <button key={tb.key} role="tab" aria-selected={filter === tb.key} onClick={() => setFilter(tb.key)}
              className={`px-3 py-1.5 text-sm rounded transition-colors ${filter === tb.key ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"}`}
              data-testid={`tab-filter-${tb.key}`}>
              {tb.label} <span className="ms-1 tabular-nums opacity-80">{counts[tb.key]}</span>
            </button>
          ))}
        </div>
        <div className="relative max-w-sm flex-1">
          <Search className={`absolute ${dir === "rtl" ? "right-3" : "left-3"} top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground`} />
          <Input placeholder={t("common.search")} className={dir === "rtl" ? "pr-9" : "pl-9"} value={search} onChange={(e) => setSearch(e.target.value)} data-testid="input-search-products" />
        </div>
      </div>

      <div className="max-w-full border rounded-md bg-card overflow-x-auto [&>div]:overflow-visible" role="region" aria-label="Products table" tabIndex={0}>
        <Table className="min-w-[900px]">
          <TableHeader>
            <TableRow>
              <TableHead>{ar ? "المنتج" : "Product"}</TableHead>
              <TableHead>{ar ? "الحالة" : "Status"}</TableHead>
              <TableHead>{ar ? "الاكتمال" : "Completeness"}</TableHead>
              <TableHead>{ar ? "الباركود / المعرّف" : "Barcode / identifier"}</TableHead>
              <TableHead>{t("shop.categories")}</TableHead>
              <TableHead className="text-end">{t("product.price")}</TableHead>
              <TableHead className="text-center">{ar ? "المخزون" : "Stock"}</TableHead>
              <TableHead className="text-end">{ar ? "إجراءات" : "Actions"}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading ? (
              Array.from({ length: 4 }).map((_, i) => (
                <TableRow key={i}><TableCell colSpan={8}><div className="h-10 rounded bg-muted animate-pulse" /></TableCell></TableRow>
              ))
            ) : isError ? (
              <TableRow><TableCell colSpan={8} className="text-center py-8">
                <p className="text-destructive mb-2">{t("common.error")}</p>
                <Button variant="outline" size="sm" onClick={() => refetch()}>{ar ? "إعادة المحاولة" : "Retry"}</Button>
              </TableCell></TableRow>
            ) : filtered.length === 0 ? (
              <TableRow><TableCell colSpan={8} className="text-center py-10 text-muted-foreground">
                {filter === "draft" ? (ar ? "لا توجد مسودات" : "No drafts.") : filter === "published" ? (ar ? "لا توجد منتجات منشورة" : "No published products.") : filter === "archived" ? (ar ? "لا توجد منتجات مؤرشفة" : "No archived products.") : (ar ? "لا يوجد منتجات" : "No products found.")}
              </TableCell></TableRow>
            ) : filtered.map((p) => {
              const img = adminPrimaryImage(p);
              const pct = completeness(p);
              const legacy = !p.nameAr || !p.nameEn;
              return (
                <TableRow key={p.id} data-testid={`row-product-${p.id}`}>
                  <TableCell className="font-medium">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded border bg-card overflow-hidden shrink-0 flex items-center justify-center">
                        {img && !brokenThumbs[p.id] ? (
                          <img src={img} alt="" className="w-full h-full object-contain" onError={() => setBrokenThumbs((s) => ({ ...s, [p.id]: true }))} />
                        ) : (
                          <span className="text-[9px] leading-tight text-center text-amber-700 px-0.5">{img ? (ar ? "رابط معطل" : "Broken") : (ar ? "بلا صورة" : "No image")}</span>
                        )}
                      </div>
                      <div className="min-w-0">
                        <span className="line-clamp-1">{displayName(p, lang)}</span>
                        {legacy && <span className="text-[11px] text-amber-700">{ar ? "اسم ثنائي اللغة ناقص" : "Bilingual name incomplete"}</span>}
                      </div>
                    </div>
                  </TableCell>
                  <TableCell>
                    {p.status === "published" ? (
                      <span className="rounded-full bg-emerald-100 text-emerald-900 px-2 py-0.5 text-xs font-medium" data-testid={`status-product-${p.id}`}>{ar ? "منشور" : "Published"}</span>
                    ) : p.status === "archived" ? (
                      <span className="rounded-full bg-slate-200 text-slate-800 px-2 py-0.5 text-xs font-medium" data-testid={`status-product-${p.id}`}>{ar ? "مؤرشف" : "Archived"}</span>
                    ) : (
                      <span className="rounded-full bg-amber-100 text-amber-900 px-2 py-0.5 text-xs font-medium" data-testid={`status-product-${p.id}`}>{ar ? "مسودة" : "Draft"}</span>
                    )}
                  </TableCell>
                  <TableCell className="max-w-[220px]">
                    <div className="flex items-center gap-2">
                      <div className="h-1.5 w-16 rounded bg-muted overflow-hidden">
                        <div className={`h-full ${p.readyToPublish ? "bg-emerald-600" : "bg-amber-500"}`} style={{ width: `${pct}%` }} />
                      </div>
                      <span className="text-xs tabular-nums">{p.readyToPublish ? (ar ? "جاهز" : "Ready") : `${pct}%`}</span>
                    </div>
                    {p.missingFields.length > 0 && (
                      <p className="mt-1 text-[11px] text-muted-foreground line-clamp-2" data-testid={`text-missing-${p.id}`}>
                        {(ar ? "ناقص: " : "Missing: ") + p.missingFields.map((f) => missingLabel(f, lang)).join(ar ? "، " : ", ")}
                      </p>
                    )}
                  </TableCell>
                  <TableCell className="font-mono text-xs" dir="ltr">{p.barcode || p.sku || (p.variants ?? []).filter(v => v.active && v.barcode).map(v => v.barcode).join(" · ") || missingText}</TableCell>
                  <TableCell>{p.categoryId == null ? missingText : ar ? getCategoryDisplay(p.categoryName).nameAr : getCategoryDisplay(p.categoryName).nameEn}</TableCell>
                  <TableCell className="text-end font-medium text-primary">{p.price == null ? missingText : formatSAR(p.price)}</TableCell>
                  <TableCell className="text-center text-xs">
                    {p.inStock == null || p.stockQty == null ? missingText : p.inStock
                      ? <span className="rounded-full px-2 py-0.5 bg-green-100 text-green-800">{ar ? "متوفر" : "Yes"}{p.stockQty != null ? ` (${p.stockQty})` : ""}</span>
                      : <span className="rounded-full px-2 py-0.5 bg-red-100 text-red-800">{ar ? "غير متوفر" : "No"}</span>}
                  </TableCell>
                  <TableCell className="text-end whitespace-nowrap">
                    {p.status === "archived" ? (
                      <Button variant="ghost" size="sm" disabled={restoreM.isPending} onClick={() => restore(p)} data-testid={`button-restore-${p.id}`}>
                        <ArchiveRestore className="w-4 h-4 me-1" />{ar ? "استعادة" : "Restore"}
                      </Button>
                    ) : p.status === "draft" ? (
                      <Button variant="ghost" size="sm" onClick={() => setPreviewing(p)} data-testid={`button-preview-${p.id}`}>
                        <Eye className="w-4 h-4 me-1" />{ar ? "معاينة ونشر" : "Preview"}
                      </Button>
                    ) : (
                      <Button variant="ghost" size="sm" onClick={() => setToUnpublish(p)} data-testid={`button-unpublish-${p.id}`}>
                        <EyeOff className="w-4 h-4 me-1" />{ar ? "إلغاء النشر" : "Unpublish"}
                      </Button>
                    )}
                    <Button variant="ghost" size="icon" onClick={() => { setEditing(p); setFormOpen(true); }} data-testid={`button-edit-${p.id}`}><Edit className="w-4 h-4" /></Button>
                    <Button variant="ghost" size="icon" title={ar ? "السعر" : "Price"} aria-label={ar ? "تعديل السعر" : "Edit price"} onClick={() => setPricing(p)} data-testid={`button-price-${p.id}`}><Tag className="w-4 h-4" /></Button>
                    {p.status !== "archived" && (
                      <Button variant="ghost" size="icon" title={ar ? "أرشفة" : "Archive"} aria-label={ar ? "أرشفة" : "Archive"} onClick={() => setToArchive(p)} data-testid={`button-archive-${p.id}`}><Archive className="w-4 h-4" /></Button>
                    )}
                    <Button variant="ghost" size="icon" className="text-destructive" onClick={() => setToDelete(p)} data-testid={`button-delete-${p.id}`}><Trash2 className="w-4 h-4" /></Button>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>

      <ProductFormDialog open={formOpen} onOpenChange={setFormOpen} product={editing} categories={categories} onSavedPreview={setPreviewing} />
      <ProductPreviewDialog product={previewing} onClose={() => setPreviewing(null)} />
      <PriceDialog product={pricing ? (products?.find((x) => x.id === pricing.id) ?? pricing) : null} onClose={() => setPricing(null)} />

      <AlertDialog open={!!toArchive} onOpenChange={(o) => !o && setToArchive(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{ar ? "أرشفة المنتج؟" : "Archive this product?"}</AlertDialogTitle>
            <AlertDialogDescription>{ar ? "يختفي من المتجر والمعاينة دون حذف بياناته، ويمكن استعادته كمسودة لاحقًا." : "It is hidden from the store and preview without deleting data, and can be restored as a draft later."}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("common.cancel")}</AlertDialogCancel>
            <AlertDialogAction onClick={confirmArchive} data-testid="button-confirm-archive">{archiveM.isPending ? t("common.loading") : ar ? "أرشفة" : "Archive"}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={!!toDelete} onOpenChange={(o) => !o && setToDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{ar ? "تأكيد الحذف" : "Delete this product?"}</AlertDialogTitle>
            <AlertDialogDescription>{ar ? "سيتم حذف المنتج نهائياً ولا يمكن التراجع." : "This permanently deletes the product and cannot be undone."}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("common.cancel")}</AlertDialogCancel>
            <AlertDialogAction onClick={confirmDelete} className="bg-destructive text-destructive-foreground hover:bg-destructive/90" data-testid="button-confirm-delete">
              {deleteM.isPending ? t("common.loading") : t("common.delete")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={!!toUnpublish} onOpenChange={(o) => !o && setToUnpublish(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{ar ? "إلغاء نشر المنتج؟" : "Unpublish this product?"}</AlertDialogTitle>
            <AlertDialogDescription>
              {ar ? "سيعود المنتج إلى مسودة ويختفي من المتجر والعروض العامة." : "It returns to draft and disappears from the public shop and offers."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("common.cancel")}</AlertDialogCancel>
            <AlertDialogAction onClick={confirmUnpublish} data-testid="button-confirm-unpublish">
              {unpublishM.isPending ? t("common.loading") : ar ? "إلغاء النشر" : "Unpublish"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
