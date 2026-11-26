/** Published state is a disposable fixture only; no publish endpoint is called. */
import { readFileSync } from "node:fs";
import pg from "pg";
const r = JSON.parse(readFileSync("/tmp/fmc-claude-runtime.json","utf8"));
if (!r.database.includes("/fixture?host=/tmp/fmc-claude-")) throw new Error("Not an isolated DB");
const db=new pg.Pool({connectionString:r.database});
for(const [id,name,price] of [[1001,"Isolated NoIR fixture",100],[1002,"Isolated Gauge fixture",null]] as const){
  const folder=id===1001?"noir-fitover-black":"candela-distance-gauge-24mm";
  const image=`/product-images/rebuild/assets/${folder}/01-primary.webp`;
  await db.query(`INSERT INTO products(id,name,name_en,name_ar,sku,status,category_id,price,currency,vat_rate,price_tax_inclusion,stock_qty,in_stock,image_url)
    VALUES($1,$2,$2,$3,$4,'published',9,$5,'SAR',15,'exclusive',100,true,$6) ON CONFLICT(id) DO NOTHING`,
    [id,name,`منتج اختبار معزول ${id}`,`ISOLATED-${id}`,price,image]);
  const count=await db.query("SELECT id FROM product_media WHERE product_id=$1",[id]);
  if(!count.rowCount)for(let n=0;n<2;n++)await db.query(`INSERT INTO product_media(product_id,type,url,"order","primary",publication)
    VALUES($1,'image',$2,$3,$4,'published')`,[id,n?`/product-images/rebuild/assets/${folder}/02-gallery.webp`:image,n,n===0]);
}
for(const [q,p] of [[5,100],[10,150]])await db.query(`INSERT INTO product_variants(product_id,pack_label,pack_quantity,barcode,price,currency,vat_rate,price_tax_inclusion,available_for_sale,active,sort_order)
  VALUES(1002,$1,$2,$3,$4,'SAR',15,'exclusive',true,true,$2) ON CONFLICT(product_id,pack_label) DO NOTHING`,
  [`Set of ${q}`,q,`FIXTURE-GAUGE-${q}`,p]);
await db.end();
console.log("Isolated published fixtures ready: 1001 (100 + 15 VAT), 1002 (packs 100/150 + 15% VAT). No publishing request.");
