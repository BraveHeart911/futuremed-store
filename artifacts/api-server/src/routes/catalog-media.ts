import { Router, type Request, type Response } from "express";
import { db, productsTable, productMediaTable, mediaFilesTable } from "@workspace/db";
import { eq } from "drizzle-orm";
import { resolve, sep } from "node:path";
import { realpath } from "node:fs/promises";
import { lookupSession } from "../lib/admin-security";

const router = Router();
async function serve(req: Request, res: Response, legacy = false, poster = false, idOverride?: number): Promise<void> {
  res.setHeader("Cache-Control", "private, no-store");
  res.setHeader("Vary", "Cookie");
  res.setHeader("X-Robots-Tag", "noindex, nofollow, noarchive");
  const id = idOverride ?? Number(req.params.id);
  if (!Number.isSafeInteger(id) || id < 1) { res.status(404).end(); return; }
  const [record] = legacy
    ? await db.select({ url: productsTable.imageUrl, status: productsTable.status }).from(productsTable).where(eq(productsTable.id,id))
    : await db.select({ url: productMediaTable.url, poster: productMediaTable.poster, publication: productMediaTable.publication, status: productsTable.status })
      .from(productMediaTable).innerJoin(productsTable,eq(productsTable.id,productMediaTable.productId)).where(eq(productMediaTable.id,id));
  if (!record) { res.status(404).end(); return; }
  const isPublic = record.status === "published" && (!("publication" in record) || record.publication === "published");
  if (!isPublic && !(await lookupSession(req))) { res.status(404).end(); return; }
  const url = poster && "poster" in record ? record.poster : record.url;
  if (typeof url !== "string" || !url) { res.status(404).end(); return; }
  res.setHeader("X-Content-Type-Options","nosniff");
  res.setHeader("Cross-Origin-Resource-Policy","same-origin");
  if (url.startsWith("/api/media-files/")) {
    const fid = Number(url.split("/").pop());
    const [file] = await db.select().from(mediaFilesTable).where(eq(mediaFilesTable.id,fid));
    if (!file) { res.status(404).end(); return; }
    res.setHeader("Content-Type",file.mime); res.end(file.data); return;
  }
  if (!url.startsWith("/product-images/")) { res.status(404).end(); return; }
  try {
    const root = await realpath(resolve(process.cwd(),"../fmc-store/public/product-images"));
    const file = await realpath(resolve(root,decodeURIComponent(url.slice("/product-images/".length))));
    if (!file.startsWith(root+sep)) { res.status(404).end(); return; }
    res.sendFile(file,{cacheControl:false,lastModified:false,etag:false});
  } catch { res.status(404).end(); }
}
router.get("/catalog-image-source",async(req,res):Promise<void>=>{
  res.setHeader("Cache-Control","private, no-store");res.setHeader("Vary","Cookie");
  const url=typeof req.query.path==="string"?req.query.path:"";
  if(!url.startsWith("/product-images/")||url.length>2000){res.status(404).end();return;}
  const [m]=await db.select({id:productMediaTable.id}).from(productMediaTable).where(eq(productMediaTable.url,url)).limit(1);
  if(m){await serve(req,res,false,false,m.id);return;}
  const [p]=await db.select({id:productsTable.id}).from(productsTable).where(eq(productsTable.imageUrl,url)).limit(1);
  if(!p){res.status(404).end();return;}await serve(req,res,true,false,p.id);
});
router.get("/catalog-media/product/:id",(req,res)=>serve(req,res,true));
router.get("/catalog-media/:id/poster",(req,res)=>serve(req,res,false,true));
router.get("/catalog-media/:id",(req,res)=>serve(req,res));
export default router;
