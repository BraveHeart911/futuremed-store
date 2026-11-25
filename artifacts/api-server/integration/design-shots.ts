/**
 * Captures storefront screenshots (public pages, guest only) for before/after design evidence and checks
 * every page for horizontal overflow and page errors. Read-only: no cart writes, no orders, no sign-in.
 * Usage: SHOTS_LABEL=before tsx integration/design-shots.ts
 */
import { chromium } from "playwright-core";
import { mkdirSync } from "node:fs";

const WEB = process.env.E2E_WEB_BASE ?? "http://localhost:80";
const LABEL = process.env.SHOTS_LABEL ?? "after";
const OUT = `${process.env.SHOTS_DIR ?? "/home/runner/workspace/generated-artifacts/design-shots"}/${LABEL}`;
const WIDTHS = (process.env.SHOTS_WIDTHS ?? "320,375,430,768,1024,1280,1440").split(",").map(Number);
const PAGES = (process.env.SHOTS_PAGES ?? "/,/shop,/categories,/favorites,/cart,/checkout,/maintenance,/offers,/invoice-request,/account").split(",");

mkdirSync(OUT, { recursive: true });
const launch = () => chromium.launch({ executablePath: process.env.CHROMIUM_PATH ?? "/repl/tools/bin/chromium", args: ["--no-sandbox", "--disable-dev-shm-usage"] });
const problems: string[] = [];
let shots = 0;
for (const lang of (process.env.SHOTS_LANGS ?? "ar,en").split(",")) for (const width of WIDTHS) {
  const browser = await launch();
  try {
    const ctx = await browser.newContext({ viewport: { width, height: width < 768 ? 860 : 900 }, reducedMotion: "reduce" });
    await ctx.addInitScript(l => { localStorage.setItem("fmc_lang", l); localStorage.setItem("fmc_analytics_consent", "denied"); }, lang);
    const page = await ctx.newPage();
    const errors: string[] = [];
    page.on("pageerror", e => errors.push(e.message));
    for (const path of PAGES) {
      try { await page.goto(WEB + path, { waitUntil: "load", timeout: 30000 }); await page.waitForLoadState("networkidle", { timeout: 8000 }).catch(() => {}); }
      catch (e) { problems.push(`load failed ${lang} ${width} ${path}: ${(e as Error).message.split("\n")[0]}`); continue; }
      await page.evaluate(async () => {
        document.querySelectorAll("img[loading=lazy]").forEach(i => i.setAttribute("loading", "eager"));
        await Promise.all([...document.images].map(i => i.complete ? null : new Promise(r => { i.onload = i.onerror = r; setTimeout(r, 4000); })));
      });
      await page.waitForTimeout(500);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      if (overflow > 1) problems.push(`overflow ${overflow}px ${lang} ${width} ${path}`);
      const name = path === "/" ? "home" : path.slice(1).replace(/\//g, "-");
      await page.screenshot({ path: `${OUT}/${lang}-${width}-${name}.png`, fullPage: true });
      shots++;
    }
    if (errors.length) problems.push(`page errors ${lang} ${width}: ${errors.join(" | ")}`);
    await ctx.close();
  } catch (e) { problems.push(`crash ${lang} ${width}: ${(e as Error).message.split("\n")[0]}`); }
  finally { await browser.close().catch(() => {}); }
}
console.log(`design shots (${LABEL}): ${shots}`);
console.log(problems.length ? `PROBLEMS:\n${problems.join("\n")}` : "no overflow, no page errors");
