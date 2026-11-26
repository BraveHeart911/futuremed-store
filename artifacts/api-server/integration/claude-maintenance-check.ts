/** Actual booking UI checks on disposable fixtures, never Development. */
import { chromium } from "playwright-core";
import { mkdirSync, writeFileSync } from "node:fs";
import assert from "node:assert/strict";
const base="http://localhost:5099";
const out="/home/runner/workspace/generated-artifacts/claude-integration/maintenance-browser";
mkdirSync(out,{recursive:true});
const browser=await chromium.launch({executablePath:"/repl/tools/bin/chromium",args:["--no-sandbox"]});
const results:unknown[]=[];
try{
  for(const [lang,service,width] of [["ar","candela-gentle",375],["en","lutronic-spectra",1280]] as const){
    const ctx=await browser.newContext({viewport:{width,height:900},reducedMotion:"reduce"});
    await ctx.addInitScript(l=>{localStorage.setItem("fmc_lang",l);localStorage.setItem("fmc_analytics_consent","denied");},lang);
    const page=await ctx.newPage();await page.goto(base+"/maintenance");
    assert.ok(await page.getByTestId("button-service-clarity-ii").isDisabled());
    await page.getByTestId("placeholder-clarity-ii-image").waitFor();
    await page.getByTestId(`button-service-${service}`).click();
    await page.getByTestId("input-maintenance-name").fill("Isolated Maintenance Fixture");
    await page.getByTestId("input-maintenance-phone").fill("0500000000");
    await page.getByTestId("input-maintenance-email").fill("maintenance@example.invalid");
    await page.getByTestId("input-maintenance-message").fill("Synthetic isolated test request. No actual equipment or customer.");
    const response=page.waitForResponse(r=>r.url().endsWith("/api/maintenance-requests")&&r.request().method()==="POST");
    await page.getByTestId("button-maintenance-submit").click();
    assert.equal((await response).status(),201);
    await page.getByTestId("status-maintenance-success").waitFor();
    await page.screenshot({path:`${out}/${lang}-${width}-${service}.png`,fullPage:true});
    results.push({lang,width,service,submitted:true,clarityDisabled:true});
    await ctx.close();
  }
  const rejected=await fetch(base+"/api/maintenance-requests",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({service:"clarity-ii",name:"Fixture",email:"fixture@example.invalid",phone:"0500000000",message:"Must be rejected"})});
  assert.equal(rejected.status,400);
  results.push({clarityServerRejection:400});
}finally{await browser.close();}
writeFileSync(out+"/results.json",JSON.stringify(results,null,2));console.log("PASS: Candela Gentle AR/mobile and Spectra incl. XT EN/desktop actual isolated bookings; Clarity disabled in UI and rejected server-side.");
