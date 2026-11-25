import { useEffect, useMemo, useState } from "react";
import { Link, useSearch, useLocation } from "wouter";
import { useListCategories, type Product, type Category } from "@workspace/api-client-react";
import { useQuery } from "@tanstack/react-query";
import { apiBase, useL } from "@/lib/l";
import { track } from "@/lib/analytics";
import { Skeleton } from "@/components/ui/skeleton";
import { Search, SlidersHorizontal, AlertCircle, RefreshCw, X, PackageSearch, ArrowDownUp } from "lucide-react";
import { getCategoryDisplay } from "@/lib/categories";
import { useI18n } from "@/lib/i18n";
import { ProductCard, type CardMode } from "@/components/ProductCard";
import { Sheet, SheetContent, SheetTitle, SheetDescription, SheetClose } from "@/components/ui/sheet";

export { getPrimaryImageUrl } from "@/components/ProductCard";

type NamedOption = { id: number; nameEn: string; nameAr: string };
type CatalogFilters = {
  productManufacturers: string[];
  deviceManufacturers: NamedOption[];
  deviceModels: (NamedOption & { manufacturerId: number })[];
};
async function getJson<T>(path: string): Promise<T> {
  const res = await fetch(`${apiBase}${path}`, { headers: { Accept: "application/json" } });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json() as Promise<T>;
}
const FILTER_KEYS = ["categoryId", "brand", "deviceManufacturerId", "deviceModelId", "search"] as const;
export type SortKey = "recommended" | "price-asc" | "price-desc" | "newest";

/** Client-side ordering of server results. "Recommended" keeps the server order; no popularity or ratings exist. */
export function sortProducts(list: Product[], sort: SortKey): Product[] {
  if (sort === "recommended") return list;
  const copy = [...list];
  // Products with no purchasable price (e.g. no available pack) sort last for price orders.
  const p = (x: Product) => (x.price > 0 ? x.price : null);
  if (sort === "price-asc" || sort === "price-desc") {
    const dirn = sort === "price-asc" ? 1 : -1;
    return copy.sort((a, b) => (p(a) == null ? 1 : p(b) == null ? -1 : (p(a)! - p(b)!) * dirn) || a.id - b.id);
  }
  return copy.sort((a, b) => (Date.parse(b.createdAt ?? "") || 0) - (Date.parse(a.createdAt ?? "") || 0) || b.id - a.id);
}

export function SortSelect({ value, onChange, disabled }: { value: SortKey; onChange?: (v: SortKey) => void; disabled?: boolean }) {
  const L = useL();
  return (
    <label className="relative flex h-11 min-w-0 flex-1 items-center rounded-xl border bg-white sm:flex-none">
      <span className="sr-only">{L("الترتيب", "Sort")}</span>
      <ArrowDownUp className="pointer-events-none absolute start-3 h-4 w-4 text-muted-foreground" />
      <select value={value} disabled={disabled} onChange={(e) => onChange?.(e.target.value as SortKey)} data-testid="select-sort"
        className="h-full w-full min-w-0 cursor-pointer appearance-none rounded-xl bg-transparent pe-3 ps-9 text-sm font-medium outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed sm:w-56">
        <option value="recommended">{L("الترتيب: المقترح", "Sort: Recommended")}</option>
        <option value="price-asc">{L("السعر: من الأقل", "Price: low to high")}</option>
        <option value="price-desc">{L("السعر: من الأعلى", "Price: high to low")}</option>
        <option value="newest">{L("الأحدث", "Newest")}</option>
      </select>
    </label>
  );
}

export function CategoryChips({ categories, selected, onSelect }: { categories?: Pick<Category, "id" | "name">[]; selected: number | null; onSelect: (id: number | null) => void }) {
  const { lang } = useI18n();
  const L = useL();
  const chip = (active: boolean) => `shrink-0 rounded-full border px-4 h-10 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${active ? "border-primary bg-primary text-primary-foreground" : "bg-white hover:border-primary/40 hover:text-primary"}`;
  return (
    <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 hide-scrollbar sm:mx-0 sm:flex-wrap sm:px-0" role="group" aria-label={L("الفئات", "Categories")}>
      <button type="button" className={chip(selected === null)} aria-pressed={selected === null} onClick={() => onSelect(null)} data-testid="chip-category-all">{L("الكل", "All")}</button>
      {categories?.map((c) => {
        const d = getCategoryDisplay(c.name);
        return <button key={c.id} type="button" className={chip(selected === c.id)} aria-pressed={selected === c.id} onClick={() => onSelect(c.id)} data-testid={`chip-category-${c.id}`}>{lang === "ar" ? d.nameAr : d.nameEn}</button>;
      })}
    </div>
  );
}

export function ProductGrid({ products, mode }: { products: Product[]; mode?: CardMode }) {
  return (
    <ul className="grid grid-cols-1 gap-3 min-[340px]:grid-cols-2 sm:gap-4 md:grid-cols-3 xl:grid-cols-4" data-testid="grid-products">
      {products.map((p) => <li key={p.id} className="min-w-0"><ProductCard product={p} mode={mode} /></li>)}
    </ul>
  );
}

export default function Shop() {
  const searchString = useSearch();
  const [, setLocation] = useLocation();
  const params = new URLSearchParams(searchString);
  const categoryIdParam = params.get("categoryId");
  const searchParam = params.get("search") ?? "";
  const { lang } = useI18n();
  const L = useL();

  const [search, setSearch] = useState(searchParam);
  useEffect(() => setSearch(searchParam), [searchParam]);
  const [sort, setSort] = useState<SortKey>((params.get("sort") as SortKey) || "recommended");
  const [filtersOpen, setFiltersOpen] = useState(false);

  const parsedCategoryId = categoryIdParam ? parseInt(categoryIdParam, 10) : null;
  const selectedCategory = parsedCategoryId != null && !isNaN(parsedCategoryId) ? parsedCategoryId : null;
  const brand = params.get("brand") ?? "";
  const deviceManufacturerId = params.get("deviceManufacturerId") ?? "";
  const deviceModelId = params.get("deviceModelId") ?? "";

  const { data: categories } = useListCategories();
  const { data: filters } = useQuery({ queryKey: ["catalog-filters"], queryFn: () => getJson<CatalogFilters>("/api/catalog-filters") });
  const productQuery = new URLSearchParams();
  if (selectedCategory) productQuery.set("categoryId", String(selectedCategory));
  if (searchParam) productQuery.set("search", searchParam);
  if (brand) productQuery.set("brand", brand);
  if (deviceModelId) productQuery.set("deviceModelId", deviceModelId);
  else if (deviceManufacturerId) productQuery.set("deviceManufacturerId", deviceManufacturerId);
  const { data: products, isLoading, error, refetch } = useQuery({
    queryKey: ["products", productQuery.toString()],
    queryFn: () => getJson<Product[]>(`/api/products?${productQuery.toString()}`),
  });
  const sorted = useMemo(() => sortProducts(products ?? [], sort), [products, sort]);

  const navigate = (next: URLSearchParams) => setLocation(`/shop${next.toString() ? `?${next.toString()}` : ""}`);
  const setParam = (key: (typeof FILTER_KEYS)[number] | "sort", value: string) => {
    const next = new URLSearchParams(searchString);
    if (value) next.set(key, value); else next.delete(key);
    if (key === "deviceManufacturerId") next.delete("deviceModelId");
    if (key !== "sort" && key !== "search") track("filter_use");
    navigate(next);
  };
  const models = (filters?.deviceModels ?? []).filter((m) => !deviceManufacturerId || String(m.manufacturerId) === deviceManufacturerId);
  const advancedCount = [brand, deviceManufacturerId, deviceModelId].filter(Boolean).length;
  const hasFilters = FILTER_KEYS.some((k) => params.has(k));
  const optionName = (o: NamedOption) => (lang === "ar" ? o.nameAr : o.nameEn);

  const submitSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const term = search.trim();
    if (term) track("search", { searchText: term });
    setParam("search", term);
  };
  const clearAll = () => { setSearch(""); navigate(new URLSearchParams(sort !== "recommended" ? { sort } : {})); };

  const selectCls = "h-11 w-full rounded-xl border bg-white px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60";
  const filterFields = (
    <div className="space-y-5">
      <label className="block text-sm">
        <span className="mb-1.5 block font-semibold">{L("الشركة المصنّعة للمنتج", "Product manufacturer")}</span>
        <select data-testid="filter-brand" value={brand} onChange={(e) => setParam("brand", e.target.value)} className={selectCls}>
          <option value="">{L("الكل", "All")}</option>
          {filters?.productManufacturers.map((b) => <option key={b} value={b}>{b}</option>)}
        </select>
      </label>
      <label className="block text-sm">
        <span className="mb-1.5 block font-semibold">{L("الشركة المصنّعة للجهاز المتوافق", "Compatible device manufacturer")}</span>
        <select data-testid="filter-device-manufacturer" value={deviceManufacturerId} onChange={(e) => setParam("deviceManufacturerId", e.target.value)} className={selectCls} disabled={!filters?.deviceManufacturers.length}>
          <option value="">{L("الكل", "All")}</option>
          {filters?.deviceManufacturers.map((m) => <option key={m.id} value={m.id}>{optionName(m)}</option>)}
        </select>
      </label>
      <label className="block text-sm">
        <span className="mb-1.5 block font-semibold">{L("طراز الجهاز المتوافق", "Compatible device model")}</span>
        <select data-testid="filter-device-model" value={deviceModelId} onChange={(e) => setParam("deviceModelId", e.target.value)} disabled={models.length === 0} className={selectCls}>
          <option value="">{L("الكل", "All")}</option>
          {models.map((m) => <option key={m.id} value={m.id}>{optionName(m)}</option>)}
        </select>
      </label>
      {filters && filters.deviceManufacturers.length === 0 && (
        <p className="rounded-xl bg-secondary/70 p-3 text-xs leading-relaxed text-muted-foreground" data-testid="text-compat-unverified">
          {L("تظهر فلاتر التوافق بعد اعتماد بيانات التوافق.", "Compatibility filters appear once compatibility is verified.")}
        </p>
      )}
    </div>
  );

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 md:py-10">
      <header className="mb-5 md:mb-7">
        <h1 className="font-display text-2xl font-bold md:text-4xl">{L("المتجر", "Shop")}</h1>
        <p className="mt-1 text-sm text-muted-foreground md:text-base">{L("مستلزمات وقطع غيار أجهزة الليزر الطبية", "Medical laser supplies and spare parts")}</p>
      </header>

      <div className="lg:grid lg:grid-cols-[260px_1fr] lg:gap-8">
        <aside className="hidden lg:block" aria-label={L("الفلاتر", "Filters")}>
          <div className="sticky top-28 rounded-2xl border bg-white p-5">
            <h2 className="mb-4 flex items-center gap-2 font-semibold"><SlidersHorizontal className="h-4 w-4 text-primary" />{L("تصفية المنتجات", "Filter products")}</h2>
            {filterFields}
            {hasFilters && <button onClick={clearAll} className="mt-5 h-11 w-full rounded-xl border text-sm font-medium hover:bg-secondary" data-testid="button-clear-filters">{L("مسح الكل", "Clear all")}</button>}
          </div>
        </aside>

        <div className="min-w-0">
          <form onSubmit={submitSearch} role="search" className="relative">
            <label className="sr-only" htmlFor="shop-search">{L("ابحث عن منتج أو رقم القطعة", "Search products or part number")}</label>
            <Search className="pointer-events-none absolute start-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <input id="shop-search" type="search" enterKeyHint="search" value={search} onChange={(e) => setSearch(e.target.value)} data-testid="input-shop-search"
              placeholder={L("ابحث عن منتج أو رقم القطعة…", "Search products or part number…")}
              className="h-12 w-full rounded-xl border bg-white pe-24 ps-10 text-base outline-none focus:border-primary focus:ring-2 focus:ring-ring/25" />
            <button type="submit" className="absolute end-1.5 top-1.5 h-9 rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground hover:bg-primary/90" data-testid="button-shop-search">{L("بحث", "Search")}</button>
          </form>

          <div className="mt-3 flex gap-2">
            <button type="button" onClick={() => setFiltersOpen(true)} aria-haspopup="dialog" data-testid="button-open-filters"
              className="relative inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-xl border bg-white px-4 text-sm font-medium hover:border-primary/40 sm:flex-none lg:hidden">
              <SlidersHorizontal className="h-4 w-4 text-primary" />{L("تصفية المنتجات", "Filters")}
              {advancedCount > 0 && <span className="grid h-5 min-w-5 place-items-center rounded-full bg-primary px-1 text-[10px] font-bold text-primary-foreground">{advancedCount}</span>}
            </button>
            <SortSelect value={sort} onChange={(v) => { setSort(v); setParam("sort", v === "recommended" ? "" : v); }} />
          </div>

          <div className="mt-4"><CategoryChips categories={categories} selected={selectedCategory} onSelect={(id) => setParam("categoryId", id == null ? "" : String(id))} /></div>

          {(searchParam || hasFilters) && (
            <div className="mt-3 flex flex-wrap items-center gap-2 text-sm" aria-live="polite">
              {searchParam && (
                <span className="inline-flex items-center gap-1 rounded-full bg-secondary px-3 py-1">
                  “{searchParam}”
                  <button onClick={() => setParam("search", "")} className="grid h-6 w-6 place-items-center rounded-full hover:bg-accent" aria-label={L("إزالة البحث", "Remove search")}><X className="h-3.5 w-3.5" /></button>
                </span>
              )}
              <button onClick={clearAll} className="text-primary underline-offset-4 hover:underline" data-testid="button-clear-all">{L("مسح الكل", "Clear all")}</button>
            </div>
          )}

          <div className="mt-5">
            {error ? (
              <div role="alert" className="flex flex-col items-center gap-3 rounded-2xl border border-destructive/30 bg-destructive/5 p-6 text-center">
                <AlertCircle className="h-6 w-6 text-destructive" />
                <p className="text-sm">{L("حدث خطأ في تحميل المنتجات.", "There was a problem loading the products.")}</p>
                <button onClick={() => refetch()} className="inline-flex h-10 items-center gap-2 rounded-full border bg-white px-4 text-sm font-medium"><RefreshCw className="h-4 w-4" />{L("إعادة المحاولة", "Retry")}</button>
              </div>
            ) : isLoading ? (
              <div className="grid grid-cols-1 gap-3 min-[340px]:grid-cols-2 sm:gap-4 md:grid-cols-3 xl:grid-cols-4">
                {Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="aspect-[3/4] rounded-2xl" />)}
              </div>
            ) : sorted.length === 0 ? (
              <div className="flex flex-col items-center rounded-2xl border border-dashed bg-white px-6 py-14 text-center" data-testid={hasFilters ? "status-no-results" : "status-catalog-empty"}>
                <span className="mb-4 grid h-14 w-14 place-items-center rounded-full bg-secondary text-primary"><PackageSearch className="h-6 w-6" /></span>
                {hasFilters ? (
                  <>
                    <p className="font-semibold">{L("لا توجد منتجات منشورة تطابق اختيارك.", "No published products match your selection.")}</p>
                    <button onClick={clearAll} className="mt-4 h-11 rounded-full border px-5 text-sm font-medium hover:bg-secondary">{L("مسح الفلاتر", "Clear filters")}</button>
                  </>
                ) : (
                  <>
                    <p className="font-semibold">{L("لا توجد منتجات منشورة في المتجر حاليًا.", "No products are published in the store yet.")}</p>
                    <p className="mt-1 max-w-sm text-sm text-muted-foreground">{L("يمكنك طلب تسعيرة أو التواصل معنا للاستفسار عن القطع.", "You can request a quote or contact us about parts.")}</p>
                    <div className="mt-5 flex flex-wrap justify-center gap-2">
                      <Link href="/quote" className="inline-flex h-11 items-center rounded-full bg-primary px-5 text-sm font-semibold text-primary-foreground">{L("طلب تسعيرة", "Request a quote")}</Link>
                      <Link href="/contact" className="inline-flex h-11 items-center rounded-full border bg-white px-5 text-sm font-medium">{L("تواصل معنا", "Contact us")}</Link>
                    </div>
                  </>
                )}
              </div>
            ) : (
              <>
                <p className="mb-3 text-sm text-muted-foreground" aria-live="polite">{L(`${sorted.length} منتج`, `${sorted.length} ${sorted.length === 1 ? "product" : "products"}`)}</p>
                <ProductGrid products={sorted} />
              </>
            )}
          </div>
        </div>
      </div>

      <Sheet open={filtersOpen} onOpenChange={setFiltersOpen}>
        <SheetContent side="bottom" hideClose className="flex max-h-[88dvh] flex-col gap-0 rounded-t-3xl p-0">
          <div className="flex items-center justify-between gap-3 border-b px-4 py-3">
            <SheetTitle className="font-display text-lg">{L("تصفية المنتجات", "Filter products")}</SheetTitle>
            <SheetDescription className="sr-only">{L("اختر الفلاتر ثم اعرض النتائج", "Choose filters then view results")}</SheetDescription>
            <SheetClose className="grid h-11 w-11 place-items-center rounded-full hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" aria-label={L("إغلاق", "Close")} data-testid="button-filters-close"><X className="h-5 w-5" /></SheetClose>
          </div>
          <div className="flex-1 overflow-y-auto overscroll-contain px-4 py-5">
            <p className="mb-2 text-sm font-semibold">{L("الفئة", "Category")}</p>
            <div className="mb-6"><CategoryChips categories={categories} selected={selectedCategory} onSelect={(id) => setParam("categoryId", id == null ? "" : String(id))} /></div>
            {filterFields}
          </div>
          <div className="flex gap-2 border-t bg-white px-4 pt-3" style={{ paddingBottom: "calc(0.75rem + env(safe-area-inset-bottom))" }}>
            <button onClick={clearAll} className="h-12 flex-1 rounded-xl border text-sm font-medium hover:bg-secondary" data-testid="button-sheet-clear">{L("مسح الكل", "Clear all")}</button>
            <SheetClose className="h-12 flex-[2] rounded-xl bg-primary text-sm font-semibold text-primary-foreground" data-testid="button-sheet-apply">
              {isLoading ? L("عرض النتائج", "Show results") : L(`عرض ${sorted.length} نتيجة`, `Show ${sorted.length} results`)}
            </SheetClose>
          </div>
        </SheetContent>
      </Sheet>
    </div>
  );
}
