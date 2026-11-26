import { useCatalogCategories as useListCategories } from "@/lib/catalog-hooks";
import { CategoryGrid } from "@/components/home/CategorySection";
import { PageHeader, ErrorState } from "@/components/PageHeader";
import { useL } from "@/lib/l";

export default function Categories() {
  const L = useL();
  const { data, isLoading, isError, refetch } = useListCategories();
  return (
    <div>
      <PageHeader eyebrow="CATEGORIES" title={L("فئات المنتجات", "Product categories")} lead={L("اختر الفئة لعرض القطع والمستهلكات المتاحة فيها.", "Choose a category to see the parts and consumables listed in it.")} />
      <div className="mx-auto max-w-7xl px-4 sm:px-6 py-10">
        {isError ? (
          <ErrorState message={L("تعذر تحميل الفئات.", "Could not load categories.")} onRetry={() => refetch()} retryLabel={L("إعادة المحاولة", "Retry")} />
        ) : !isLoading && (!data || data.length === 0) ? (
          <p className="rounded-2xl border border-dashed p-10 text-center text-muted-foreground" data-testid="status-categories-empty">{L("لا توجد فئات منشورة بعد.", "No categories published yet.")}</p>
        ) : (
          <CategoryGrid categories={data} isLoading={isLoading} />
        )}
      </div>
    </div>
  );
}
