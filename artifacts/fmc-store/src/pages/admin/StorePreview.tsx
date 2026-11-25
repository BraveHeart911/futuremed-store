import { useMemo, useState } from "react";
import { useAdminListProducts, useListCategories, type AdminProduct, type Product } from "@workspace/api-client-react";
import { Lock, Eye, ShoppingCart, AlertTriangle, Package, Truck, ClipboardCheck } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { useI18n } from "@/lib/i18n";
import { useL } from "@/lib/l";
import { getCategoryDisplay } from "@/lib/categories";
import { HeroSection } from "@/components/home/HeroSection";
import { CategoryGrid, SectionHeading } from "@/components/home/CategorySection";
import { ProductGrid, SortSelect, CategoryChips, sortProducts, type SortKey } from "@/pages/Shop";
import { Price, getPrimaryImageUrl, purchaseState } from "@/components/ProductCard";
import { ProductGallery } from "@/components/ProductGallery";
import { PackSelector } from "@/components/PackSelector";
import { MaintenancePanel } from "@/components/store/MaintenancePanel";
import { ProductPreviewDialog } from "@/components/admin/products/ProductPreviewDialog";

/**
 * Maps a Draft admin product onto the public card shape for design review only. Rules:
 * - unknown values stay unknown (null/absent); nothing is invented,
 * - barcode, cost and internal fields are never copied,
 * - manufacturer/part number follow the public rule (hidden while an identity review is open),
 * - VAT-inclusive prices are not computed on the client, so they show as "calculated at checkout".
 */
export function toPreviewProduct(p: AdminProduct): Product {
  const packs = (p.variants ?? []).filter((v) => v.active);
  const packPrices = packs.map((v) => v.price).filter((x): x is number => typeof x === "number");
  return {
    id: p.id,
    name: p.name,
    nameAr: p.nameAr ?? null,
    nameEn: p.nameEn ?? null,
    sku: p.sku ?? "",
    description: p.description ?? null,
    price: packs.length ? (packPrices.length ? Math.min(...packPrices) : 0) : p.price ?? 0,
    compareAtPrice: p.compareAtPrice ?? null,
    categoryId: p.categoryId ?? 0,
    categoryName: p.categoryName,
    imageUrl: p.imageUrl ?? null,
    inStock: p.inStock === true,
    stockQty: p.stockQty ?? undefined,
    createdAt: p.createdAt,
    media: p.media.filter((m) => m.type === "image" && m.publication === "published"),
    variants: packs.map((v) => ({
      id: v.id, packLabel: v.packLabel, packQuantity: v.packQuantity ?? null, price: v.price ?? null, currency: v.currency ?? null,
      salesUnit: v.salesUnit ?? null, available: v.availableForSale === true, vatRate: v.vatRate ?? null, priceWithVat: null,
    })),
    vatRate: p.vatRate ?? null,
    priceWithVat: null,
    productManufacturer: p.identityReview ? null : p.productManufacturer ?? null,
    partNumber: p.identityReview ? null : p.partNumber ?? null,
    compatibleDevices: [],
  };
}

type Tab = "home" | "shop" | "categories" | "product" | "cart";

export default function AdminStorePreview() {
  const { lang } = useI18n();
  const L = useL();
  const { data: raw, isLoading, isError } = useAdminListProducts();
  const { data: categories } = useListCategories();
  const [tab, setTab] = useState<Tab>("home");
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [dialogFor, setDialogFor] = useState<AdminProduct | null>(null);
  const [sort, setSort] = useState<SortKey>("recommended");
  const [cat, setCat] = useState<number | null>(null);

  const drafts = useMemo(() => (raw ?? []).filter((p) => p.status === "draft"), [raw]);
  const products = useMemo(() => drafts.map(toPreviewProduct), [drafts]);
  const counts = useMemo(() => {
    const c: Record<number, number> = {};
    products.forEach((p) => { c[p.categoryId] = (c[p.categoryId] ?? 0) + 1; });
    return c;
  }, [products]);
  // Admin-only illustration: the primary photo of the first Draft product in each category.
  const catImages = useMemo(() => {
    const m: Record<number, string | null> = {};
    products.forEach((p) => { if (m[p.categoryId] == null) m[p.categoryId] = getPrimaryImageUrl(p) ?? null; });
    return m;
  }, [products]);
  const catsWithCount = (categories ?? []).map((c) => ({ ...c, productCount: counts[c.id] ?? 0 }));
  const imageCount = drafts.reduce((n, p) => n + p.media.filter((m) => m.type === "image").length, 0);
  const packCount = drafts.reduce((n, p) => n + (p.variants ?? []).filter((v) => v.active).length, 0);

  const open = (id: number) => { setSelectedId(id); setTab("product"); window.scrollTo({ top: 0 }); };
  const mode = { kind: "preview" as const, onOpen: open };
  const shopList = sortProducts(products.filter((p) => cat == null || p.categoryId === cat), sort);
  const selected = products.find((p) => p.id === selectedId) ?? products[0] ?? null;
  const selectedAdmin = drafts.find((p) => p.id === selected?.id) ?? null;

  const tabs: { id: Tab; label: string }[] = [
    { id: "home", label: L("الرئيسية", "Home") },
    { id: "shop", label: L("المتجر", "Shop") },
    { id: "categories", label: L("الفئات", "Categories") },
    { id: "product", label: L("المنتج", "Product") },
    { id: "cart", label: L("السلة", "Cart") },
  ];

  return (
    <div className="space-y-5" data-testid="page-store-preview">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">{L("معاينة تصميم المتجر", "Store design preview")}</h1>
          <p className="mt-1 text-sm text-muted-foreground">{L("عرض المسودات بتصميم المتجر الجديد للمراجعة الداخلية فقط.", "Draft products in the new storefront design, for internal review only.")}</p>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-100 px-3 py-1 text-xs font-semibold text-amber-900" data-testid="status-store-preview-draft">
          <Lock className="h-3.5 w-3.5" />{L("مسودة — غير منشورة للعامة · الشراء معطّل", "Draft — not public · purchasing disabled")}
        </span>
      </div>

      <div className="grid gap-2 text-xs text-muted-foreground sm:grid-cols-3" data-testid="text-preview-counts">
        <span className="rounded-xl border bg-card px-3 py-2">{L("منتجات مسودة", "Draft products")}: <b className="text-foreground">{drafts.length}</b></span>
        <span className="rounded-xl border bg-card px-3 py-2">{L("صور", "Images")}: <b className="text-foreground">{imageCount}</b></span>
        <span className="rounded-xl border bg-card px-3 py-2">{L("عبوات", "Packs")}: <b className="text-foreground">{packCount}</b></span>
      </div>

      <div className="flex gap-1 overflow-x-auto rounded-xl border bg-card p-1 hide-scrollbar" role="tablist" aria-label={L("صفحات المعاينة", "Preview pages")}>
        {tabs.map((t) => (
          <button key={t.id} role="tab" aria-selected={tab === t.id} onClick={() => setTab(t.id)} data-testid={`tab-preview-${t.id}`}
            className={`h-10 shrink-0 rounded-lg px-4 text-sm font-medium ${tab === t.id ? "bg-primary text-primary-foreground" : "hover:bg-secondary"}`}>{t.label}</button>
        ))}
      </div>

      {isError ? (
        <p role="alert" className="rounded-xl border border-destructive/30 bg-destructive/5 p-4 text-sm">{L("تعذر تحميل المسودات.", "Could not load drafts.")}</p>
      ) : isLoading ? (
        <Skeleton className="h-96 rounded-2xl" />
      ) : (
        <div className="overflow-hidden rounded-2xl border bg-background" role="tabpanel">
          {tab === "home" && (
            <div>
              <HeroSection />
              <section className="py-8 px-4 sm:px-6">
                <SectionHeading title={L("تصفح الفئات", "Browse categories")} />
                <CategoryGrid categories={catsWithCount} images={catImages} linkless />
                <PendingNote />
              </section>
              <section className="pb-8 px-4 sm:px-6">
                <SectionHeading title={L("منتجات مميزة", "Featured products")} />
                <ProductGrid products={products.slice(0, 8)} mode={mode} />
              </section>
            </div>
          )}

          {tab === "shop" && (
            <div className="p-4 sm:p-6 space-y-4">
              <div className="flex gap-2"><SortSelect value={sort} onChange={setSort} /></div>
              <CategoryChips categories={categories} selected={cat} onSelect={setCat} />
              <p className="text-sm text-muted-foreground">{L(`${shopList.length} منتج`, `${shopList.length} products`)}</p>
              <ProductGrid products={shopList} mode={mode} />
            </div>
          )}

          {tab === "categories" && (
            <div className="p-4 sm:p-6">
              <CategoryGrid categories={catsWithCount} images={catImages} linkless />
              <PendingNote />
            </div>
          )}

          {tab === "product" && selected && selectedAdmin && (
            <div className="p-4 sm:p-6">
              <label className="mb-4 block text-sm">
                <span className="mb-1.5 block font-medium">{L("اختر منتجًا", "Choose a product")}</span>
                <select value={selected.id} onChange={(e) => setSelectedId(Number(e.target.value))} className="h-11 w-full max-w-xl rounded-xl border bg-white px-3" data-testid="select-preview-product">
                  {products.map((p) => <option key={p.id} value={p.id}>#{p.id} · {(lang === "ar" ? p.nameAr : p.nameEn) || p.name}</option>)}
                </select>
              </label>
              <PreviewProduct product={selected} admin={selectedAdmin} onOpenDialog={() => setDialogFor(selectedAdmin)} />
            </div>
          )}

          {tab === "cart" && <PreviewCart products={products.slice(0, 3)} />}
        </div>
      )}

      <ProductPreviewDialog product={dialogFor} onClose={() => setDialogFor(null)} />
    </div>
  );
}

function PendingNote() {
  const L = useL();
  return (
    <p className="mt-3 flex items-start gap-2 rounded-xl bg-amber-50 p-3 text-xs text-amber-900" data-testid="text-category-art-pending">
      <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
      {L("صور الفئات هنا من منتجات مسودة وبانتظار موافقة المالك. المتجر العام يعرض أيقونات محايدة حتى الاعتماد.", "Category photos here come from Draft products and await owner authorisation. The public store shows neutral icons until approved.")}
    </p>
  );
}

function PreviewProduct({ product, admin, onOpenDialog }: { product: Product; admin: AdminProduct; onOpenDialog: () => void }) {
  const { lang } = useI18n();
  const L = useL();
  const [packId, setPackId] = useState<number | null>(null);
  const name = (lang === "ar" ? product.nameAr : product.nameEn) || product.name;
  const packs = product.variants ?? [];
  const pack = packs.find((v) => v.id === packId) ?? null;
  const { available } = purchaseState(product);
  const cat = getCategoryDisplay(product.categoryName);
  const unknown = <span className="italic text-muted-foreground">{L("غير معروف", "Unknown")}</span>;
  const price = pack ? pack.price : packs.length ? null : admin.price ?? null;
  return (
    <div className="grid gap-6 md:grid-cols-2" data-testid={`preview-product-${product.id}`}>
      <ProductGallery key={product.id} product={product} name={name} />
      <div className="flex min-w-0 flex-col gap-4">
        <div>
          <p className="text-xs text-muted-foreground">{lang === "ar" ? cat.nameAr : cat.nameEn}</p>
          <h2 className="font-display text-2xl font-bold">{name}</h2>
          <span className={`mt-2 inline-block rounded-full px-2.5 py-0.5 text-xs font-semibold ${available ? "bg-accent text-accent-foreground" : "bg-muted text-muted-foreground"}`}>{available ? L("متاح للطلب", "Available to order") : L("غير متاح حاليًا", "Currently unavailable")}</span>
        </div>
        <div className="rounded-2xl border bg-white p-4">
          {price == null ? (
            packs.length ? <p className="text-sm text-muted-foreground">{L("اختر العبوة لعرض السعر", "Choose a pack to see the price")}</p> : unknown
          ) : <Price amount={price} className="font-display text-3xl font-bold text-primary" />}
          <p className="mt-1.5 text-xs text-muted-foreground">{L("السعر قبل الضريبة. يُحسب السعر شامل الضريبة على الخادم بعد النشر.", "Price before VAT. The VAT-inclusive price is computed by the server once published.")}</p>
        </div>
        {packs.length > 0 && <PackSelector packs={packs.map((v) => ({ id: v.id, packLabel: v.packLabel, price: v.price, available: true }))} value={packId} onChange={setPackId} lang={lang} />}
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 rounded-2xl border bg-white p-4 text-sm">
          <dt className="text-muted-foreground">{L("الشركة المصنّعة", "Manufacturer")}</dt><dd>{product.productManufacturer ?? unknown}</dd>
          <dt className="text-muted-foreground">{L("رقم القطعة", "Part number")}</dt><dd dir="ltr" className="text-start font-mono">{product.partNumber ?? unknown}</dd>
          <dt className="text-muted-foreground">SKU</dt><dd dir="ltr" className="text-start font-mono">{product.sku || unknown}</dd>
        </dl>
        {product.description && <p className="whitespace-pre-line text-sm leading-7 text-muted-foreground">{product.description}</p>}
        <div className="flex flex-wrap gap-2">
          <button disabled className="inline-flex h-12 flex-1 items-center justify-center gap-2 rounded-xl bg-muted text-sm font-semibold text-muted-foreground" data-testid="button-store-preview-cart-disabled">
            <ShoppingCart className="h-4 w-4" />{L("الشراء معطّل في المعاينة", "Purchasing disabled in preview")}
          </button>
          <button onClick={onOpenDialog} className="inline-flex h-12 items-center gap-2 rounded-xl border px-4 text-sm font-medium hover:bg-secondary" data-testid="button-store-preview-details">
            <Eye className="h-4 w-4" />{L("بيانات النشر", "Publish details")}
          </button>
        </div>
        <MaintenancePanel linkless />
      </div>
    </div>
  );
}

function PreviewCart({ products }: { products: Product[] }) {
  const { lang } = useI18n();
  const L = useL();
  const lines = products.map((p) => {
    const firstPack = (p.variants ?? []).find((v) => v.price != null) ?? null;
    return { p, pack: firstPack, unit: firstPack ? firstPack.price : (p.variants?.length ? null : p.price) };
  });
  const allKnown = lines.every((l) => l.unit != null);
  const subtotal = lines.reduce((s, l) => s + (l.unit ?? 0), 0);
  return (
    <div className="grid gap-6 p-4 sm:p-6 lg:grid-cols-[1fr_340px]">
      <ul className="space-y-3">
        {lines.map(({ p, pack, unit }) => {
          const img = getPrimaryImageUrl(p);
          return (
            <li key={p.id} className="flex gap-3 rounded-2xl border bg-white p-3">
              <span className="grid h-20 w-20 shrink-0 place-items-center overflow-hidden rounded-xl bg-[hsl(140_22%_96%)]">
                {img ? <img src={img} alt="" className="h-full w-full object-contain p-1.5 mix-blend-multiply" /> : <Package className="h-6 w-6 text-muted-foreground/40" />}
              </span>
              <div className="min-w-0 flex-1">
                <p className="line-clamp-2 text-sm font-semibold">{(lang === "ar" ? p.nameAr : p.nameEn) || p.name}</p>
                {pack && <p className="text-xs text-muted-foreground">{pack.packLabel}</p>}
                <p className="mt-1 text-sm font-bold text-primary">{unit == null ? <span className="font-normal italic text-muted-foreground">{L("السعر غير معروف", "Price unknown")}</span> : <Price amount={unit} />}</p>
              </div>
              <span className="self-center rounded-lg border px-3 py-1 text-sm tabular-nums">1</span>
            </li>
          );
        })}
      </ul>
      <aside className="h-fit space-y-3 rounded-2xl border bg-white p-4 text-sm">
        <h3 className="font-semibold">{L("ملخص الطلب", "Order summary")}</h3>
        <div className="flex justify-between"><span className="text-muted-foreground">{L("المجموع قبل الضريبة", "Subtotal before VAT")}</span>{allKnown ? <Price amount={subtotal} /> : <span className="italic text-muted-foreground">{L("غير مكتمل", "Incomplete")}</span>}</div>
        <div className="flex justify-between"><span className="text-muted-foreground">{L("ضريبة القيمة المضافة", "VAT")}</span><span className="text-muted-foreground">{L("تُحسب عند الدفع", "Calculated at checkout")}</span></div>
        <div className="flex justify-between"><span className="flex items-center gap-1.5 text-muted-foreground"><Truck className="h-3.5 w-3.5" />{L("الشحن", "Shipping")}</span><span className="text-muted-foreground">{L("يُحدد لاحقًا", "To be confirmed")}</span></div>
        <button disabled className="mt-2 inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-muted font-semibold text-muted-foreground" data-testid="button-store-preview-checkout-disabled">
          <ClipboardCheck className="h-4 w-4" />{L("إتمام الطلب معطّل في المعاينة", "Checkout disabled in preview")}
        </button>
      </aside>
    </div>
  );
}
