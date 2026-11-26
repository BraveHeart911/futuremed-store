import { createContext, useContext } from "react";
export type PreviewState = { active: boolean; favorites: number[]; toggleFavorite: (id:number)=>void; removeFavorite: (id:number)=>void };
export const DraftPreviewContext=createContext<PreviewState>({active:false,favorites:[],toggleFavorite:()=>{},removeFavorite:()=>{}});
export const useDraftPreview=()=>useContext(DraftPreviewContext).active;
export const catalogUrl=(path:string,preview:boolean)=>{
  const base=import.meta.env.BASE_URL.replace(/\/$/,"");
  return `${base}${preview?"/api/admin/store-preview":"/api"}${path.replace(/^\/api/,"")}`;
};
export async function catalogFetch<T>(path:string,preview:boolean):Promise<T>{
  const r=await fetch(catalogUrl(path,preview),{credentials:"same-origin",cache:"no-store",headers:{Accept:"application/json"}});
  if(!r.ok){if(preview&&(r.status===401||r.status===403))window.dispatchEvent(new Event("fmc-preview-expired"));throw Error(`HTTP ${r.status}`);}
  return r.json();
}
