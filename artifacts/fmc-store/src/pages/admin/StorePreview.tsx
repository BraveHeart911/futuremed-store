import { useEffect, useState } from "react";
import { Router,Route,Switch } from "wouter";
import { QueryClient,QueryClientProvider } from "@tanstack/react-query";
import { Lock,LogOut } from "lucide-react";
import { DraftPreviewContext } from "@/lib/draft-preview";
import { useL,apiBase } from "@/lib/l";
import { PublicLayout } from "@/components/layout/PublicLayout";
import Home from "@/pages/Home";
import Shop from "@/pages/Shop";
import Categories from "@/pages/Categories";
import ProductDetail from "@/pages/ProductDetail";
import Favorites from "@/pages/Favorites";
import { fetchAdminSession } from "@/lib/admin-auth";

/** The existing preview entry now hosts the ACTUAL storefront, not a parallel tabbed mockup. */
export default function AdminStorePreview(){
  const L=useL();
  const [client]=useState(()=>new QueryClient({defaultOptions:{queries:{staleTime:0,gcTime:0,retry:false}}}));
  const [favorites,setFavorites]=useState<number[]>([]);
  const [expired,setExpired]=useState(false);
  const [locked,setLocked]=useState(false);
  useEffect(()=>{
    const expire=()=>{client.clear();setFavorites([]);setExpired(true);};
    const hide=()=>setLocked(true);
    const show=()=>{void fetchAdminSession().then(s=>s.authenticated?setLocked(false):expire()).catch(expire);};
    window.addEventListener("fmc-preview-expired",expire);
    window.addEventListener("pagehide",hide);
    window.addEventListener("pageshow",show);
    return()=>{client.clear();window.removeEventListener("fmc-preview-expired",expire);window.removeEventListener("pagehide",hide);window.removeEventListener("pageshow",show);};
  },[client]);
  const exit=()=>{client.clear();setFavorites([]);};
  if(expired||locked)return <div className="p-6" role="alert">{L("يلزم التحقق من جلسة الإدارة لعرض المسودات.", "An authorized admin session is required to view drafts.")} <a href={`${apiBase}/admin/store-preview`}>{L("تسجيل الدخول", "Sign in")}</a></div>;
  return <QueryClientProvider client={client}>
    <DraftPreviewContext.Provider value={{active:true,favorites,toggleFavorite:id=>setFavorites(xs=>xs.includes(id)?xs.filter(x=>x!==id):[id,...xs]),removeFavorite:id=>setFavorites(xs=>xs.filter(x=>x!==id))}}>
      <div data-testid="page-store-preview">
        <Router base="/admin/store-preview">
          <PublicLayout previewBanner={<div role="region" aria-label={L("معاينة المسودات", "Draft preview")} data-testid="banner-draft-preview" className="flex flex-wrap items-center justify-between gap-2 border-b border-amber-300 bg-amber-100 px-4 py-2 text-xs font-semibold text-amber-950">
          <span className="flex items-center gap-2"><Lock className="h-4 w-4 shrink-0"/>{L("معاينة مسودات محمية — غير منشورة · الشراء معطّل", "Protected Draft Preview — unpublished · purchasing disabled")}</span>
          <a onClick={exit} href={`${apiBase}/admin/products`} className="inline-flex min-h-9 items-center gap-1 rounded-lg border border-amber-600/40 px-3" data-testid="button-exit-preview"><LogOut className="h-4 w-4"/>{L("خروج من المعاينة", "Exit preview")}</a>
        </div>}>
            <Switch>
              <Route path="/"><Home/></Route>
              <Route path="/shop"><Shop/></Route>
              <Route path="/categories"><Categories/></Route>
              <Route path="/products/:id"><ProductDetail/></Route>
              <Route path="/favorites"><Favorites/></Route>
              <Route><div className="fm-container py-10" data-testid="status-preview-purchasing-disabled"><h1 className="text-xl font-bold">{L("الشراء والعمليات معطّلة في المعاينة", "Purchasing and submissions are disabled in preview")}</h1><p className="mt-3">{L("لا تُنشأ سلة عامة أو طلبات أو دفعات. ارجع للمتجر لمراجعة المسودات.", "No public cart, order or payment is created. Return to the shop to inspect drafts.")}</p><a href={`${apiBase}/admin/store-preview/shop`} className="fm-btn fm-btn-primary mt-5">{L("عودة للمتجر", "Back to shop")}</a></div></Route>
            </Switch>
          </PublicLayout>
        </Router>
      </div>
    </DraftPreviewContext.Provider>
  </QueryClientProvider>;
}
