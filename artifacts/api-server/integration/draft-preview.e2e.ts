/**
 * Read-only browser check of the Admin draft preview for the Distance Gauge pack products (Development only).
 * Signs in with the owner's Super Admin secrets (never printed), opens each gauge preview at 375/768/1280 px in
 * Arabic and English, selects every pack, and checks price/barcode/draft badge and that add-to-cart stays disabled.
 * Screenshots go to /tmp (not committed). Nothing is written: no publish, no edits.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import pg from "pg";
import { chromium } from "playwright-core";

const WEB = process.env.E2E_WEB_BASE ?? "http://localhost:80";
const OUT = process.env.E2E_SHOTS ?? "/tmp/fmc-draft-preview";
const DB = new pg.Pool({ connectionString: process.env.DATABASE_URL! });

test("admin draft preview: every gauge and pack at 375/768/1280 in AR and EN", async () => {
  const gauges = (await DB.query(`SELECT p.id, p.status, json_agg(json_build_object('id', v.id, 'label', v.pack_label, 'barcode', v.barcode, 'price', v.price::float) ORDER BY v.sort_order, v.id) packs
    FROM products p JOIN product_variants v ON v.product_id = p.id WHERE p.name_en ILIKE '%Distance Gauge%' GROUP BY p.id ORDER BY p.id`)).rows;
  await DB.end();
  assert.equal(gauges.length, 5, "five gauge products");
  assert.ok(gauges.every(g => g.status === "draft"), "all gauges are Draft");
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH ?? "/repl/tools/bin/chromium", args: ["--no-sandbox"] });
  let checks = 0;
  try {
    for (const lang of ["ar", "en"]) for (const width of [375, 768, 1280]) {
      const ctx = await browser.newContext({ viewport: { width, height: 900 } });
      await ctx.addInitScript(l => localStorage.setItem("fmc_lang", l), lang);
      const page = await ctx.newPage();
      const errors: string[] = [];
      page.on("pageerror", e => errors.push(e.message));
      await page.goto(WEB + "/admin/products");
      await page.getByTestId("input-admin-email").fill(process.env.ADMIN_PRIMARY_EMAIL!.trim());
      await page.getByTestId("input-admin-password").fill(process.env.ADMIN_PRIMARY_PASSWORD!);
      await page.getByTestId("button-admin-login").click();
      await page.getByTestId("button-admin-logout").waitFor({ state: "attached", timeout: 20000 });
      await page.goto(WEB + "/admin/products");
      for (const g of gauges) {
        await page.getByTestId(`button-preview-${g.id}`).click();
        const dlg = page.getByRole("dialog");
        await dlg.getByTestId("status-preview-draft").waitFor();
        assert.equal(await dlg.getAttribute("dir") ?? (await page.locator("html").getAttribute("dir")), lang === "ar" ? "rtl" : "ltr");
        for (const pack of g.packs) {
          await dlg.getByTestId(`toggle-pack-${pack.id}`).click();
          assert.equal((await dlg.getByTestId("text-preview-barcode").innerText()).trim(), pack.barcode, `barcode ${g.id}/${pack.id}`);
          const price = await dlg.getByTestId("text-preview-price").innerText();
          assert.ok(price.replace(/[^\d.]/g, "").includes(String(Math.trunc(pack.price))), `price ${g.id}/${pack.id}: ${price}`);
          assert.ok(await dlg.getByTestId("button-preview-cart-disabled").isDisabled());
          const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
          assert.equal(overflow, false, `horizontal overflow ${lang} ${width} ${g.id}`);
          await page.screenshot({ path: `${OUT}/${lang}-${width}-p${g.id}-v${pack.id}.png` });
          checks++;
        }
        await page.keyboard.press("Escape");
        await dlg.waitFor({ state: "detached" });
      }
      assert.deepEqual(errors, [], `page errors ${lang} ${width}`);
      await ctx.close();
    }
  } finally { await browser.close(); }
  console.log(`draft-preview checks: ${checks}`);
});
