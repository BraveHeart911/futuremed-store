/** Focused, read-only hero evidence. Never signs in, submits a form, or writes data. */
import { chromium, type Page } from "playwright-core";
import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";

const phase=process.env.HERO_PHASE ?? "after";
assert.ok(["before","after"].includes(phase));
const out=`/home/runner/workspace/generated-artifacts/hero-responsive/${phase}`;
mkdirSync(out,{recursive:true});
const browser=await chromium.launch({
  executablePath:"/repl/tools/bin/chromium",
  args:["--no-sandbox","--autoplay-policy=no-user-gesture-required"],
});
const results:unknown[]=[];
const blocked:string[]=[];
async function metrics(page:Page){
  return page.evaluate(()=>{
    const rect=(selector:string)=>{
      const el=document.querySelector(selector)!;
      const r=el.getBoundingClientRect();
      return {x:r.x,y:r.y,width:r.width,height:r.height,bottom:r.bottom};
    };
    const video=document.querySelector<HTMLVideoElement>('[data-testid="video-hero"]');
    const still=document.querySelector<HTMLImageElement>('[data-testid="hero-media-frame"] img');
    const media=video??still!;
    return {
      hero:rect('[data-testid="section-hero"]'),
      frame:rect('[data-testid="hero-media-frame"]'),
      copy:rect('[data-testid="hero-copy"]'),
      services:rect('[data-testid="section-services"]'),
      categories:rect('#home-categories'),
      ctas:[...document.querySelectorAll<HTMLElement>('[data-testid^="link-hero-"]')].map(el=>{
        const r=el.getBoundingClientRect();
        return {height:r.height,width:r.width,y:r.y,href:el.getAttribute("href")};
      }),
      dir:document.documentElement.dir,
      overflow:document.documentElement.scrollWidth-innerWidth,
      fit:getComputedStyle(media).objectFit,
      intrinsic:video?{w:video.videoWidth,h:video.videoHeight}:{w:still!.naturalWidth,h:still!.naturalHeight},
      video:video?{muted:video.muted,autoplay:video.autoplay,loop:video.loop,inline:video.playsInline,currentTime:video.currentTime,duration:video.duration}:null,
      servicesCount:document.querySelectorAll('[data-testid^="link-quick-"]').length,
      tilesCount:document.querySelectorAll('[data-testid^="card-category-"]').length,
    };
  });
}
try{
  const widths=phase==="before"?[375,768,1410]:[320,375,390,430,768,1024,1280,1410,1440];
  for(const lang of ["ar","en"])for(const width of widths){
    const height=width>=1024?814:width===768?1024:844;
    const context=await browser.newContext({viewport:{width,height},reducedMotion:"no-preference"});
    // tsx's keepNames helper is needed by nested functions serialized into page.evaluate.
    await context.addInitScript("window.__name = (fn) => fn;");
    await context.addInitScript(l=>{
      localStorage.setItem("fmc_lang",l);
      localStorage.setItem("fmc_analytics_consent","denied");
    },lang);
    await context.route("**/api/**",route=>{
      const req=route.request();
      if(!["GET","HEAD"].includes(req.method())){blocked.push(req.method()+" "+new URL(req.url()).pathname);return route.abort();}
      return route.continue();
    });
    const page=await context.newPage();const errors:string[]=[];
    page.on("pageerror",e=>errors.push(e.message));
    await page.goto("http://localhost:80/",{waitUntil:"load"});
    await page.waitForFunction(()=>{
      const v=document.querySelector<HTMLVideoElement>('[data-testid="video-hero"]');
      return v&&v.readyState>=2&&v.currentTime>0;
    },null,{timeout:45000});
    await page.locator('[data-testid="link-quick-maintenance"]').waitFor();
    await page.locator('#home-categories').waitFor();
    await page.evaluate(()=>document.fonts.ready);
    // Same approved frame in before/after captures, with the actual working motion control.
    await page.getByTestId("button-hero-motion").click();
    await page.getByTestId("video-hero").evaluate((v:HTMLVideoElement)=>{v.currentTime=0.3;});
    await page.waitForFunction(()=>!document.querySelector<HTMLVideoElement>('[data-testid="video-hero"]')!.seeking);
    const m=await metrics(page);
    assert.equal(m.dir,lang==="ar"?"rtl":"ltr");
    assert.ok(m.overflow<=1,`${lang}/${width}: overflow ${m.overflow}`);
    assert.ok(Math.abs(m.frame.width/m.frame.height-16/9)<0.01);
    assert.ok(Math.abs(m.intrinsic.w/m.intrinsic.h-16/9)<0.01);
    assert.equal(m.fit,"contain");
    assert.ok(m.video?.muted&&m.video.autoplay&&m.video.loop&&m.video.inline);
    assert.equal(m.servicesCount,4);
    assert.equal(m.tilesCount,6);
    assert.deepEqual(m.ctas.map(c=>c.href),["/shop","/maintenance"]);
    assert.ok(m.ctas.every(c=>c.height>=44&&c.width>=44));
    if(phase==="after"){
      if(width>=1024){
        assert.ok(Math.abs(m.frame.y+m.frame.height/2-(m.copy.y+m.copy.height/2))<2,"vertically centered");
        assert.ok(lang==="ar"?m.frame.x<m.copy.x:m.frame.x>m.copy.x,"logical RTL/LTR arrangement");
        assert.ok(m.hero.height>=400&&m.hero.height<=480,`desktop hero ${m.hero.height}`);
        const ratio=m.frame.width/(m.frame.width+m.copy.width);
        assert.ok(ratio>=0.6&&ratio<=0.65,`media share ${ratio}`);
      }else{
        assert.ok(m.frame.bottom<=m.copy.y+1,"compact stacked tablet/mobile");
        assert.ok(Math.abs(m.frame.width-width)<1,"full width video");
      }
      assert.ok(Math.abs(m.ctas[0].y-m.ctas[1].y)<1,"CTAs on one row");
      if(width===1410){
        assert.ok(m.services.bottom<=height,"all service shortcuts above fold");
        assert.ok(m.categories.y<height-30,"category heading visible");
      }
    }
    assert.deepEqual(errors,[]);
    await page.screenshot({path:`${out}/${lang}-${width}x${height}.png`});
    results.push({lang,width,height,...m,errors});
    await context.close();
  }
}finally{
  await browser.close();
  writeFileSync(out+"/results.json",JSON.stringify({phase,results,blockedMutatingRequests:blocked},null,2));
}
assert.deepEqual(blocked,[],"unexpected write attempt");
console.log(`PASS ${phase}: ${results.length} AR/EN actual-video layouts, screenshots, full-frame/overflow/touch-target checks; no mutating requests.`);
