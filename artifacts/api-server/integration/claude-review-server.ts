/** Local-only fixture environment for the controlled Claude integration. */
import express from "express";
import http from "node:http";
import path from "node:path";
import { spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { writeFileSync, unlinkSync } from "node:fs";
import pg from "pg";

const url = process.env.DATABASE_URL!;
if (!url.includes("/fixture?host=/tmp/fmc-claude-") || !url.endsWith("&port=55444"))
  throw new Error("Refusing non-disposable database");
const db = new pg.Pool({ connectionString: url });
const password = `Fixture-${randomBytes(24).toString("hex")}`;
const secondaryPassword = `Fixture-${randomBytes(24).toString("hex")}`;
const email = "claude-primary@example.invalid";
const secondary = "claude-secondary@example.invalid";
const root = path.resolve(import.meta.dirname, "../../..");
const assets = "/product-images/rebuild/assets/";
// Use existing approved photos as fixture images, not newly invented product photographs.
const { readdirSync } = await import("node:fs");
const available = readdirSync(path.join(root, "artifacts/fmc-store/public", assets), { recursive: true })
  .map(String).filter(n => /\.(png|jpg|webp)$/i.test(n));
if (!available.length) throw new Error("No fixture images");
await db.query(`INSERT INTO referral_settings(id) VALUES(1);
  INSERT INTO analytics_settings(id) VALUES(1);
  INSERT INTO erp_settings(id,ownership) VALUES(1,'{}');`);
const slugs = ["laser-safety-eyewear","cryogen-cooling","distance-gauges","handpiece-accessories","laser-optical","water-filtration-di"];
if (process.env.CLONE_CATALOG !== "1") {
for (let n=0;n<6;n++) await db.query("INSERT INTO categories(id,name,slug) VALUES($1,$2,$3)", [9+n,`Fixture category ${n+1}`,slugs[n]]);
for (let n=0;n<15;n++) {
  const id=34+n, gauge=n<5;
  const name=gauge ? `Fixture Distance Gauge ${n+1}` : `Fixture product ${n+1}`;
  await db.query(`INSERT INTO products(id,name,name_en,name_ar,status,category_id,price,currency,vat_rate,price_tax_inclusion,sku,stock_qty,in_stock,image_url)
    VALUES($1,$2,$2,$3,'draft',$4,$5,'SAR',15,'exclusive',$6,50,true,$7)`,
    [id,name,`منتج اختبار معزول ${n+1}`,gauge?11:9+n%6,gauge?null:100+n,`FIX-${id}`,assets+available[n%available.length]]);
  const count=n<9?5:4;
  for(let j=0;j<count;j++) await db.query(`INSERT INTO product_media(product_id,type,url,"order","primary",publication)
    VALUES($1,'image',$2,$3,$4,'published')`,[id,assets+available[(n+j)%available.length],j,j===0]);
  if (gauge) for(let j=0;j<(n<4?2:1);j++) await db.query(`INSERT INTO product_variants(product_id,pack_label,pack_quantity,barcode,price,currency,vat_rate,price_tax_inclusion,available_for_sale,active,sort_order)
    VALUES($1,$2,$3,$4,$5,'SAR',15,'exclusive',true,true,$6)`,[id,`Set of ${j?10:5}`,j?10:5,`000FIX${id}${j}`,j?150:100,j]);
}
await db.query("SELECT setval(pg_get_serial_sequence('products','id'),48); SELECT setval(pg_get_serial_sequence('categories','id'),14);");
}
const api = spawn("node",[path.join(root,"artifacts/api-server/dist/index.mjs")],{
  env:{PATH:process.env.PATH!,HOME:process.env.HOME!,NODE_ENV:"development",PORT:"18932",DATABASE_URL:url,
    ADMIN_PRIMARY_EMAIL:email,ADMIN_PRIMARY_PASSWORD:password,ADMIN_SECONDARY_EMAIL:secondary,ADMIN_SECONDARY_PASSWORD:secondaryPassword,
    SESSION_SECRET:randomBytes(32).toString("hex")},
  stdio:["ignore","ignore","inherit"]
});
const app=express();
app.use((req,res,next)=>{
  // Match Development's protection of original static product paths.
  if(req.path.includes("/product-images/")){
    const source=req.path.slice(req.path.indexOf("/product-images/"));
    res.setHeader("Cache-Control","no-store");
    res.redirect(302,`/api/catalog-image-source?path=${encodeURIComponent(source)}`);return;
  }
  if(req.path.includes("/admin/store-preview")){res.setHeader("Cache-Control","private, no-store");res.setHeader("X-Robots-Tag","noindex, nofollow, noarchive");}
  next();
});
app.use("/api",(req,res)=>{
  const upstream=http.request({hostname:"127.0.0.1",port:18932,path:"/api"+req.url,method:req.method,
    headers:{...req.headers,"x-forwarded-proto":"http"}},r=>{res.writeHead(r.statusCode??502,r.headers);r.pipe(res);});
  upstream.on("error",()=>res.status(502).end());req.pipe(upstream);
});
app.use(express.static(process.env.E2E_WEB_DIR!));
app.get("/{*path}",(_req,res)=>res.sendFile(path.join(process.env.E2E_WEB_DIR!,"index.html")));
const server=app.listen(5099,"0.0.0.0",()=>{
  writeFileSync("/tmp/fmc-claude-runtime.json",JSON.stringify({url:"http://localhost:5099",api:"http://localhost:18932",database:url,email,password,secondary,secondaryPassword}),{mode:0o600});
  console.log("Isolated fixture preview ready on localhost:5099. Synthetic login stored locally; no real credentials used.");
});
async function cleanup(){server.close();api.kill("SIGTERM");await db.end();try{unlinkSync("/tmp/fmc-claude-runtime.json");}catch{}process.exit();}
process.on("SIGTERM",cleanup);process.on("SIGINT",cleanup);
