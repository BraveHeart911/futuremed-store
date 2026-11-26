/** Read-only catalog acceptance; authentication/audit writes are confined to the disposable clone. */
import { readFileSync,writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import path from "node:path";
import assert from "node:assert/strict";
import pg from "pg";

const runtime=JSON.parse(readFileSync("/tmp/fmc-claude-runtime.json","utf8"));
assert.match(runtime.database,/\/fixture\?host=\/tmp\/fmc-claude-/);
const base="http://localhost:5099",root=path.resolve(import.meta.dirname,"../../..");
const output=path.join(root,"generated-artifacts/protected-store-preview");
const pool=new pg.Pool({connectionString:runtime.database});
const results:{name:string;passed:boolean;detail?:string}[]=[];
const check=(name:string,value:boolean,detail?:string)=>{results.push({name,passed:value,detail});assert.ok(value,`${name}: ${detail??""}`);};
const original=JSON.parse(readFileSync(path.join(output,"original-media.json"),"utf8")) as {id:number;url:string;sha256:string}[];
const before=(await pool.query("SELECT (SELECT count(*) FROM products)::int products,(SELECT count(*) FROM product_media)::int media,(SELECT count(*) FROM product_variants)::int variants,(SELECT count(*) FROM orders)::int orders")).rows[0];
let cookie="";
const get=(url:string,auth=false)=>fetch(base+url,{headers:auth?{Cookie:cookie}:{},redirect:"follow"});
try {
  const login=await fetch(base+"/api/admin-auth/login",{method:"POST",headers:{Origin:base,"Content-Type":"application/json"},body:JSON.stringify({email:runtime.email,password:runtime.password})});
  check("Synthetic admin login",login.status===200);
  cookie=login.headers.get("set-cookie")!.split(";")[0];
  const list=await get("/api/admin/store-preview/products",true),products=await list.json();
  check("Authorized actual snapshot contains 15 drafts",list.status===200&&products.length===15);
  check("Private response cannot be cached",/no-store/.test(list.headers.get("cache-control")??"")&&list.headers.get("vary")?.includes("Cookie")===true);
  const cats=await(await get("/api/admin/store-preview/categories",true)).json();
  check("Six underlying categories",cats.length===6);
  const eyewear=cats.find((c:any)=>c.slug==="laser-safety-eyewear");
  const eyes=await(await get(`/api/admin/store-preview/products?categoryId=${eyewear.id}`,true)).json();
  check("Eyewear shows three NoIR products",eyes.length===3&&eyes.every((p:any)=>`${p.nameEn} ${p.name}`.toLowerCase().includes("noir")));
  const gauge=cats.find((c:any)=>c.slug==="distance-gauges");
  const gauges=products.filter((p:any)=>p.categoryId===gauge.id);
  check("Five independent Distance Gauge parents",gauges.length===5);
  check("Nine actual pack variants",gauges.reduce((n:number,p:any)=>n+p.variants.length,0)===9);
  check("Public API remains empty, even with query flags",(await(await get("/api/products?preview=1&includeDrafts=true&status=draft")).json()).length===0);
  for(const route of ["/products","/categories","/catalog-filters",`/products/${products[0].id}`]){
    const r=await get("/api/admin/store-preview"+route);check(`Guest protected ${route}`,r.status===401&&/no-store/.test(r.headers.get("cache-control")??""));
  }
  let photos=0,hashes=0,guestBlocked=0,rawBlocked=0;
  for(const p of products){
    check(`Draft detail ${p.id} hidden from guests`,(await get(`/api/products/${p.id}?preview=1`)).status===404);
    const detail=await get(`/api/admin/store-preview/products/${p.id}`,true);
    check(`Authenticated detail ${p.id}`,detail.status===200);
    for(const m of p.media){
      const photo=await get(m.url,true),bytes=Buffer.from(await photo.arrayBuffer());
      if(photo.status===200&&photo.headers.get("content-type")?.startsWith("image/"))photos++;
      const expected=original.find(x=>x.id===m.id);
      if(expected&&createHash("sha256").update(bytes).digest("hex")===expected.sha256)hashes++;
      if((await get(m.url)).status===404)guestBlocked++;
      if(expected&&(await get(expected.url)).status===404)rawBlocked++;
    }
  }
  check("69 authenticated image URLs render original bytes",photos===69&&hashes===69,`${photos} image responses; ${hashes} matching SHA-256`);
  check("69 guest proxy requests blocked",guestBlocked===69);
  check("69 original static image paths also blocked",rawBlocked===69);
  const after=(await pool.query("SELECT (SELECT count(*) FROM products)::int products,(SELECT count(*) FROM product_media)::int media,(SELECT count(*) FROM product_variants)::int variants,(SELECT count(*) FROM orders)::int orders")).rows[0];
  check("Read-only acceptance changed no catalog counts or orders",JSON.stringify(before)===JSON.stringify(after)&&after.orders===0);
} finally {
  writeFileSync(path.join(output,"catalog-api-acceptance.json"),JSON.stringify({results,passed:results.filter(x=>x.passed).length,failed:results.filter(x=>!x.passed).length},null,2));
  await pool.end();
}
console.log(`Protected catalog API: ${results.length} PASS, 0 FAIL. 69/69 authorized photos byte-identical; guests blocked.`);
