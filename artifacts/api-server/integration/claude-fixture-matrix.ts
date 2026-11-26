/** Screenshot/overflow matrix for disposable published fixtures + protected draft preview. */
import { chromium } from "playwright-core";
import { readFileSync, mkdirSync, writeFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import assert from "node:assert/strict";
const r=JSON.parse(readFileSync("/tmp/fmc-claude-runtime.json","utf8"));
assert.equal(r.url,"http://localhost:5099");
const out="/home/runner/workspace/generated-artifacts/claude-integration/fixture-matrix";
mkdirSync(out,{recursive:true});
// One synthetic secondary login shared by every screenshot context.
const login=await fetch(r.url+"/api/admin-auth/login",{method:"POST",headers:{"Content-Type":"application/json",Origin:r.url,"X-Forwarded-For":"10.90.0.44"},
  body:JSON.stringify({email:r.secondary,password:r.secondaryPassword})});
assert.equal(login.status,200,"synthetic secondary login");
const cookie=login.headers.get("set-cookie")!.split(";")[0].split("=");
const details=await(await fetch(r.url+"/api/products/1002")).json();
const variant=details.variants.find((v:{packQuantity:number})=>v.packQuantity===5);
assert.ok(variant,"published fixture pack");
const browser=await chromium.launch({executablePath:"/repl/tools/bin/chromium",args:["--no-sandbox"]});
const results:unknown[]=[];
try{
for(const lang of ["ar","en"])for(const width of [320,375,430,768,1024,1280,1440]){
  const sid="fixture-matrix-"+randomUUID();
  const added=await fetch(r.url+"/api/cart/items",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({sessionId:sid,productId:1002,variantId:variant.id,quantity:2})});
  assert.equal(added.status,201,"isolated fixture cart setup");
  const ctx=await browser.newContext({viewport:{width,height:900},reducedMotion:"reduce"});
  await ctx.addCookies([{name:cookie[0],value:cookie[1],domain:"localhost",path:"/",secure:true,httpOnly:true,sameSite:"Strict"}]);
  await ctx.addInitScript(({lang,sid})=>{
    localStorage.setItem("fmc_lang",lang);localStorage.setItem("fmc_analytics_consent","denied");
    localStorage.setItem("fmc_session_id",sid);localStorage.setItem("fmc_favorites_v1","[1001]");
  },{lang,sid});
  const page=await ctx.newPage();const errors:string[]=[];page.on("pageerror",e=>errors.push(e.message));
  for(const route of ["/products/1001","/products/1002","/favorites","/cart","/checkout","/admin/store-preview"]){
    await page.goto(r.url+route,{waitUntil:"load"});
    await page.waitForTimeout(500);
    if(route==="/products/1002"){
      await page.getByTestId(`toggle-pack-${variant.id}`).click();
      await page.getByTestId("panel-price").waitFor();
    }
    if(route==="/admin/store-preview")await page.getByTestId("page-store-preview").waitFor();
    await page.evaluate(async()=>{
      document.querySelectorAll('img[loading="lazy"]').forEach(i=>i.setAttribute("loading","eager"));
      await Promise.all([...document.images].map(i=>i.complete?null:new Promise(resolve=>{i.onload=i.onerror=resolve;setTimeout(resolve,2500);})));
    });
    const overflow=await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth);
    results.push({lang,width,route,overflow,errors:[...errors]});
    await page.screenshot({path:`${out}/${lang}-${width}-${route.slice(1).replaceAll("/","-")}.png`,fullPage:true});
    assert.ok(overflow<=1,`${lang}/${width}/${route}: ${overflow}px overflow`);
  }
  assert.deepEqual(errors,[],`browser errors ${lang}/${width}`);
  await ctx.close();
}
}finally{await browser.close();writeFileSync(out+"/results.json",JSON.stringify(results,null,2));}
console.log(`PASS: ${results.length} fixture/protected-preview screenshots, AR/EN at all seven widths; no overflow or page errors.`);
