import { useState } from "react";
import { Link, useSearch, useLocation } from "wouter";
import { useListCategories, useAddToCart, getGetCartQueryKey, Product } from "@workspace/api-client-react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { apiBase } from "@/lib/l";
import { track } from "@/lib/analytics";
import { formatSAR } from "@/lib/format";
import { getSessionId } from "@/lib/session";
import { useToast } from "@/hooks/use-toast";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Search, ShoppingCart, Filter, AlertCircle, RefreshCw } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { getCategoryDisplay } from "@/lib/categories";
import { useI18n } from "@/lib/i18n";

export function getPrimaryImageUrl(product: Product): string | undefined {
  if (product.media && product.media.length > 0) {
    const images = product.media.filter(m => m.type === 'image' && m.publication === 'published');
    if (images.length > 0) {
      const primary = images.find(m => m.primary) || images[0];
      return primary.url;
    }
  }
  return product.imageUrl || undefined;
}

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

export default function Shop() {
  const searchString = useSearch();
  const [, setLocation] = useLocation();
  const params = new URLSearchParams(searchString);
  const categoryIdParam = params.get("categoryId");
  const searchParam = params.get("search");
  const { lang, t, dir } = useI18n();

  const [search, setSearch] = useState(searchParam || "");
  const [debouncedSearch, setDebouncedSearch] = useState(searchParam || "");

  const parsedCategoryId = categoryIdParam ? parseInt(categoryIdParam, 10) : null;
  const selectedCategory = isNaN(parsedCategoryId as number) ? null : parsedCategoryId;

  const brand = params.get("brand") ?? "";
  const deviceManufacturerId = params.get("deviceManufacturerId") ?? "";
  const deviceModelId = params.get("deviceModelId") ?? "";
  const { data: categories } = useListCategories();
  const { data: filters } = useQuery({ queryKey: ["catalog-filters"], queryFn: () => getJson<CatalogFilters>("/api/catalog-filters") });
  const productQuery = new URLSearchParams();
  if (selectedCategory) productQuery.set("categoryId", String(selectedCategory));
  if (debouncedSearch) productQuery.set("search", debouncedSearch);
  if (brand) productQuery.set("brand", brand);
  if (deviceModelId) productQuery.set("deviceModelId", deviceModelId);
  else if (deviceManufacturerId) productQuery.set("deviceManufacturerId", deviceManufacturerId);
  const { data: products, isLoading, error, refetch } = useQuery({
    queryKey: ["products", productQuery.toString()],
    queryFn: () => getJson<Product[]>(`/api/products?${productQuery.toString()}`),
  });
  const setParam = (key: (typeof FILTER_KEYS)[number], value: string) => {
    const next = new URLSearchParams(searchString);
    if (value) next.set(key, value); else next.delete(key);
    // Model options depend on the selected device manufacturer.
    if (key === "deviceManufacturerId") next.delete("deviceModelId");
    track("filter_use");
    setLocation(`/shop?${next.toString()}`);
  };
  const models = (filters?.deviceModels ?? []).filter(m => !deviceManufacturerId || String(m.manufacturerId) === deviceManufacturerId);
  const hasFilters = FILTER_KEYS.some(k => params.has(k));
  const optionName = (o: NamedOption) => (lang === "ar" ? o.nameAr : o.nameEn);

  const { mutate: addToCart, isPending: isAdding } = useAddToCart();
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const sessionId = getSessionId();

  const handleCategorySelect = (id: number | null) => {
    const newParams = new URLSearchParams(searchString);
    if (id === null) {
      newParams.delete("categoryId");
    } else {
      newParams.set("categoryId", id.toString());
    }
    setLocation(`/shop?${newParams.toString()}`);
  };

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    setDebouncedSearch(search);
    if (search.trim()) track("search", { searchText: search.trim() });
    const newParams = new URLSearchParams(searchString);
    if (search.trim() === "") {
      newParams.delete("search");
    } else {
      newParams.set("search", search.trim());
    }
    setLocation(`/shop?${newParams.toString()}`);
  };

  const handleClearFilters = () => {
    setSearch("");
    setDebouncedSearch("");
    setLocation(`/shop`);
  };

  const handleAddToCart = (productId: number, e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();

    addToCart({ data: { sessionId, productId, quantity: 1 } }, {
      onSuccess: () => {
        track("cart_add", { productId });
        queryClient.invalidateQueries({ queryKey: getGetCartQueryKey({ sessionId }) });
        toast({
          title: lang === 'ar' ? "تمت الإضافة" : "Added to cart",
          description: lang === 'ar' ? "أضيف المنتج إلى السلة" : "Item has been added to your cart."
        });
      },
      onError: () => {
        toast({
          title: t('common.error'),
          description: lang === 'ar' ? "فشل إضافة المنتج" : "Failed to add item to cart.",
          variant: "destructive"
        });
      }
    });
  };

  return (
    <div className="container mx-auto px-4 py-8">
      <div className="flex flex-col md:flex-row gap-8">
        {/* Sidebar Filters */}
        <div className="w-full md:w-64 shrink-0">
          <div className="sticky top-24">
            <h2 className="font-bold text-lg mb-4 flex items-center gap-2">
              <Filter className="h-5 w-5" /> {lang === 'ar' ? 'التصنيفات' : 'Filters'}
            </h2>

            <div className="space-y-6">
              <div>
                <h3 className="font-semibold mb-3 text-sm text-muted-foreground uppercase tracking-wider">{t('shop.categories')}</h3>
                <div className="space-y-2">
                  <button
                    onClick={() => handleCategorySelect(null)}
                    aria-pressed={selectedCategory === null}
                    className={`block w-full text-start text-sm py-1 transition-colors ${selectedCategory === null ? "font-bold text-primary" : "text-muted-foreground hover:text-foreground"}`}
                  >
                    {t('shop.all')}
                  </button>
                  {categories?.map((cat) => {
                    const catDisplay = getCategoryDisplay(cat.name);
                    return (
                      <button
                        key={cat.id}
                        onClick={() => handleCategorySelect(cat.id)}
                        aria-pressed={selectedCategory === cat.id}
                        className={`block w-full text-start text-sm py-1 transition-colors ${selectedCategory === cat.id ? "font-bold text-primary" : "text-muted-foreground hover:text-foreground"}`}
                      >
                        {lang === 'ar' ? catDisplay.nameAr : catDisplay.nameEn}
                      </button>
                    );
                  })}
                </div>
              </div>
              <label className="block text-sm">
                <span className="mb-1 block font-semibold text-muted-foreground">{lang === "ar" ? "الشركة المصنّعة للمنتج" : "Product manufacturer"}</span>
                <select data-testid="filter-brand" value={brand} onChange={e => setParam("brand", e.target.value)} className="h-10 w-full rounded-md border bg-background px-3">
                  <option value="">{t("shop.all")}</option>
                  {filters?.productManufacturers.map(b => <option key={b} value={b}>{b}</option>)}
                </select>
              </label>
              <label className="block text-sm">
                <span className="mb-1 block font-semibold text-muted-foreground">{lang === "ar" ? "الشركة المصنّعة للجهاز المتوافق" : "Compatible device manufacturer"}</span>
                <select data-testid="filter-device-manufacturer" value={deviceManufacturerId} onChange={e => setParam("deviceManufacturerId", e.target.value)} className="h-10 w-full rounded-md border bg-background px-3">
                  <option value="">{t("shop.all")}</option>
                  {filters?.deviceManufacturers.map(m => <option key={m.id} value={m.id}>{optionName(m)}</option>)}
                </select>
              </label>
              <label className="block text-sm">
                <span className="mb-1 block font-semibold text-muted-foreground">{lang === "ar" ? "طراز الجهاز المتوافق" : "Compatible device model"}</span>
                <select data-testid="filter-device-model" value={deviceModelId} onChange={e => setParam("deviceModelId", e.target.value)} disabled={models.length === 0} className="h-10 w-full rounded-md border bg-background px-3 disabled:opacity-60">
                  <option value="">{t("shop.all")}</option>
                  {models.map(m => <option key={m.id} value={m.id}>{optionName(m)}</option>)}
                </select>
              </label>
              {filters && filters.deviceManufacturers.length === 0 && (
                <p className="text-xs text-muted-foreground" data-testid="text-compat-unverified">{lang === "ar" ? "تظهر فلاتر التوافق بعد اعتماد بيانات التوافق." : "Compatibility filters appear once compatibility is verified."}</p>
              )}
              {hasFilters && (
                <Button variant="outline" size="sm" className="w-full" onClick={handleClearFilters} data-testid="button-clear-filters">{lang === "ar" ? "مسح الفلاتر" : "Clear filters"}</Button>
              )}
            </div>
          </div>
        </div>

        {/* Main Content */}
        <div className="flex-1">
          <div className="mb-8">
            <h1 className="text-3xl font-bold mb-4">{t('shop.title')}</h1>
            <form onSubmit={handleSearch} className="flex gap-2 max-w-md">
              <div className="relative flex-1">
                <Search className={`absolute ${dir === 'rtl' ? 'right-3' : 'left-3'} top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground`} />
                <Input
                  placeholder={t('common.search')}
                  className={dir === 'rtl' ? 'pr-9' : 'pl-9'}
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
              </div>
              <Button type="submit" variant="secondary">{lang === 'ar' ? 'بحث' : 'Search'}</Button>
            </form>
          </div>

          {error ? (
            <Alert variant="destructive" className="mb-8">
              <AlertCircle className="h-4 w-4" />
              <AlertTitle>{t('common.error')}</AlertTitle>
              <AlertDescription className="flex items-center gap-4 mt-2">
                <span>{lang === 'ar' ? 'حدث خطأ في تحميل المنتجات.' : 'There was a problem loading the product catalog.'}</span>
                <Button variant="outline" size="sm" onClick={() => refetch()}>
                  <RefreshCw className="h-4 w-4 me-2" /> {lang === 'ar' ? 'إعادة المحاولة' : 'Retry'}
                </Button>
              </AlertDescription>
            </Alert>
          ) : null}

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {isLoading ? (
              Array.from({ length: 6 }).map((_, i) => (
                <Card key={i}>
                  <CardContent className="p-4">
                    <Skeleton className="w-full aspect-square mb-4 rounded-md" />
                    <Skeleton className="h-4 w-2/3 mb-2" />
                    <Skeleton className="h-4 w-1/3 mb-4" />
                    <Skeleton className="h-10 w-full" />
                  </CardContent>
                </Card>
              ))
            ) : products?.length === 0 ? (
              <div className="col-span-full py-12 text-center text-muted-foreground">
                <p>{lang === 'ar' ? 'لم يتم العثور على منتجات مطابقة.' : 'No products found matching your criteria.'}</p>
                <Button variant="link" onClick={handleClearFilters} className="mt-2">
                  {lang === 'ar' ? 'مسح الفلاتر' : 'Clear filters'}
                </Button>
              </div>
            ) : (
              products?.map((product) => {
                const imageUrl = getPrimaryImageUrl(product);
                return (
                  <Link key={product.id} href={`/products/${product.id}`}>
                    <Card className="h-full flex flex-col hover:border-primary/50 transition-colors group cursor-pointer shadow-sm">
                      <CardContent className="p-4 flex-1 flex flex-col">
                        <div className="aspect-square bg-white rounded-md mb-4 flex items-center justify-center overflow-hidden border">
                          {imageUrl ? (
                            <img src={imageUrl} alt={product.name} className="object-contain w-full h-full p-4 group-hover:scale-105 transition-transform duration-300" />
                          ) : (
                            <div className="w-full h-full flex items-center justify-center bg-secondary/50 text-muted-foreground text-sm">
                              No Image
                            </div>
                          )}
                        </div>
                        <div className="text-xs text-muted-foreground mb-1 font-mono" dir="ltr">{product.sku}</div>
                        <h3 className="font-medium text-sm line-clamp-2 mb-2 flex-1">{(lang === "ar" ? product.nameAr : product.nameEn) || product.name}</h3>
                        <div className="flex items-center justify-between mt-auto pt-4 border-t border-border/50">
                          <div className="font-bold text-primary">{formatSAR(product.price)}</div>
                          <Button
                            size="sm"
                            variant="secondary"
                            className="h-8 w-8 p-0 rounded-full"
                            onClick={(e) => handleAddToCart(product.id, e)}
                            disabled={isAdding || !product.inStock}
                          >
                            <ShoppingCart className="h-4 w-4" />
                          </Button>
                        </div>
                      </CardContent>
                    </Card>
                  </Link>
                );
              })
            )}
          </div>
        </div>
      </div>
    </div>
  );
}