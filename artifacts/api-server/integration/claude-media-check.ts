/** Browser checks of real approved hero media; guest GETs only. */
import { chromium } from "playwright-core";
import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
const out=process.env.HERO_EVIDENCE_DIR ?? "/home/runner/workspace/generated-artifacts/claude-integration";
mkdirSync(out,{recursive:true});
const b=await chromium.launch({executablePath:"/repl/tools/bin/chromium",args:["--no-sandbox","--autoplay-policy=no-user-gesture-required"]});
const result:unknown[]=[];
try{
  for(const lang of ["ar","en"])for(const width of [320,375,430,768,1024,1280,1440]){
    const ctx=await b.newContext({viewport:{width,height:900},reducedMotion:"reduce"});
    await ctx.addInitScript(l=>{localStorage.setItem("fmc_lang",l);localStorage.setItem("fmc_analytics_consent","denied");},lang);
    const page=await ctx.newPage();await page.goto("http://localhost:80/");
    await page.locator('[data-testid="hero-media-frame"] img').waitFor();
    const box=await page.locator('[data-testid="hero-media-frame"] img').boundingBox();
    assert.ok(box && Math.abs(box.width/box.height-16/9)<0.01);
    assert.equal(await page.getByTestId("video-hero").count(),0);
    const overflow=await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth);assert.ok(overflow<=1,`${lang}/${width} overflow ${overflow}`);
    assert.equal(await page.locator("html").getAttribute("dir"),lang==="ar"?"rtl":"ltr");
    result.push({lang,width,fullFrame:true,reducedMotion:true,overflow});
    await ctx.close();
  }
  const ctx=await b.newContext({viewport:{width:1280,height:900},reducedMotion:"no-preference"});
  await ctx.addInitScript(()=>localStorage.setItem("fmc_analytics_consent","denied"));
  const page=await ctx.newPage();await page.goto("http://localhost:80/");
  const video=page.getByTestId("video-hero");await video.waitFor();
  await page.waitForFunction(()=>{const v=document.querySelector("video");return v&&v.readyState>=2&&v.currentTime>0;},null,{timeout:45000});
  const attributes=await video.evaluate((v:HTMLVideoElement)=>({muted:v.muted,loop:v.loop,playsInline:v.playsInline,autoplay:v.autoplay,src:v.currentSrc,duration:v.duration}));
  assert.ok(attributes.muted&&attributes.loop&&attributes.playsInline&&attributes.autoplay);
  await page.getByTestId("button-hero-motion").click();assert.equal(await video.evaluate((v:HTMLVideoElement)=>v.paused),true);
  await page.getByTestId("button-hero-motion").click();await page.waitForTimeout(300);assert.equal(await video.evaluate((v:HTMLVideoElement)=>v.paused),false);
  await video.evaluate((v:HTMLVideoElement)=>{v.currentTime=v.duration-0.2;});
  await page.waitForFunction(()=>{const v=document.querySelector("video");return v&&!v.seeking&&v.currentTime<2;},null,{timeout:15000});
  assert.ok(await video.evaluate((v:HTMLVideoElement)=>v.currentTime<2),"loop returned to start");
  await page.evaluate(()=>window.scrollTo(0,document.body.scrollHeight));await page.waitForTimeout(400);assert.equal(await video.evaluate((v:HTMLVideoElement)=>v.paused),true);
  await page.evaluate(()=>window.scrollTo(0,0));await page.waitForTimeout(400);assert.equal(await video.evaluate((v:HTMLVideoElement)=>v.paused),false);
  // The DOM visibility event is simulated explicitly; offscreen and all playback controls above are real browser actions.
  await page.evaluate(()=>{Object.defineProperty(document,"hidden",{configurable:true,value:true});document.dispatchEvent(new Event("visibilitychange"));});
  assert.equal(await video.evaluate((v:HTMLVideoElement)=>v.paused),true);
  result.push({playback:attributes,controls:true,loop:true,offscreen:true,visibilityEvent:"simulated hidden event paused video"});
  await ctx.close();
}finally{await b.close();}
writeFileSync(`${out}/hero-browser.json`,JSON.stringify(result,null,2));console.log("PASS: 14 full-frame/reduced-motion/RTL-LTR checks; real playback, controls, loop and offscreen pause; simulated hidden event pause.");
