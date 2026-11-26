import { useQuery } from "@tanstack/react-query";
import type { Category, Product } from "@workspace/api-client-react";
import { catalogFetch,useDraftPreview } from "./draft-preview";
type Options={query?:{enabled?:boolean;queryKey?:unknown}};
export function useCatalogProducts(params:Record<string,unknown>={},options?:Options){
  const preview=useDraftPreview();
  const q=new URLSearchParams();Object.entries(params).forEach(([k,v])=>{if(v!=null)q.set(k,String(v));});
  return useQuery({queryKey:[preview?"draft-catalog":"public-catalog","products",q.toString()],queryFn:()=>catalogFetch<Product[]>(`/products?${q}`,preview),enabled:options?.query?.enabled,retry:false});
}
export function useCatalogProduct(id:number,options?:Options){
  const preview=useDraftPreview();
  return useQuery({queryKey:[preview?"draft-catalog":"public-catalog","product",id],queryFn:()=>catalogFetch<Product>(`/products/${id}`,preview),enabled:options?.query?.enabled,retry:false});
}
export function useCatalogCategories(){
  const preview=useDraftPreview();
  return useQuery({queryKey:[preview?"draft-catalog":"public-catalog","categories"],queryFn:()=>catalogFetch<Category[]>("/categories",preview),retry:false});
}
