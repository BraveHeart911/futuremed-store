/**
 * Read-only browser acceptance for the storefront redesign (Development only). Guest checks: menu sheet header
 * (title and close never overlap), every route reachable from the menu, search sheet, filter sheet, favorites empty
 * state, honest empty catalogue. Admin checks: Store Design Preview with the Draft catalogue, purchase and favorites
 * disabled, every gauge pack selectable, nothing leaked to the guest API or favorites storage.
 * Signs in with the owner's Super Admin secret (never printed). No writes: no publish, no cart, no orders.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import pg from "pg";
import { chromium, type Page } from "playwright-core";

const WEB = process.env.E2E_WEB_BASE ?? "http://localhost:80";
const OUT = process.env.E2E_SHOTS ?? "/home/runner/workspace/generated-artifacts/design-shots/acceptance";
const launch = () => chromium.launch({ executablePath: process.env.CHROMIUM_PATH ?? "/repl/tools/bin/chromium", args: ["--no-sandbox", "--disable-dev-shm-usage"] });
const ROUTES = ["", "shop", "categories", "favorites", "offers", "quote", "maintenance", "invoice-request", "tasks", "contact", "about", "account", "referrals", "privacy"];

async function noOverflow(page: Page, label: string) {
  const o = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  assert.ok(o <= 1, `horizontal overflow ${o}px at ${label}`);
}

test("guest: menu, search, filters, favorites, honest empty states (AR/EN, 320/375/430)", async () => {
  const browser = await launch();
  try {
    for (const lang of ["ar", "en"]) for (const width of [320, 375, 430]) {
      const ctx = await browser.newContext({ viewport: { width, height: 800 }, reducedMotion: "reduce" });
      await ctx.addInitScript(l => { localStorage.setItem("fmc_lang", l); localStorage.setItem("fmc_analytics_consent", "denied"); }, lang);
      const page = await ctx.newPage();
      const errors: string[] = [];
      page.on("pageerror", e => errors.push(e.message));
      await page.goto(WEB + "/");
      await page.getByTestId("button-menu").click();
      const sheet = page.getByRole("dialog");
      const title = await sheet.getByRole("heading").first().boundingBox();
      const close = await sheet.getByTestId("button-menu-close").boundingBox();
      assert.ok(title && close, "menu title and close button visible");
      const overlap = !(title!.x + title!.width <= close!.x || close!.x + close!.width <= title!.x || title!.y + title!.height <= close!.y || close!.y + close!.height <= title!.y);
      assert.ok(!overlap, `menu title overlaps close button (${lang} ${width})`);
      assert.ok(close!.width >= 44 && close!.height >= 44, "close target >= 44px");
      for (const r of ROUTES) assert.equal(await sheet.getByTestId(`link-menu-${r || "home"}`).count(), 1, `menu link /${r}`);
      if (width === 375) await page.screenshot({ path: `${OUT}/${lang}-${width}-menu.png` });
      await sheet.getByTestId("link-menu-maintenance").click();
      await page.waitForURL(/\/maintenance$/);

      // Header controls are 44px targets
      // Favorites lives in the bottom tab bar on phones (the header keeps menu, search and cart beside the full logo).
      for (const id of ["button-menu", "button-search", "link-cart", "tab-favorites"]) {
        const b = await page.getByTestId(id).boundingBox();
        assert.ok(b && b.width >= 44 && b.height >= 44, `${id} >= 44px`);
      }
      // Search sheet → shop with query
      await page.getByTestId("button-search").click();
      await page.getByTestId("input-header-search").fill("gauge");
      await page.keyboard.press("Enter");
      await page.waitForURL(/\/shop\?search=gauge/);
      await page.getByTestId("status-no-results").waitFor();
      // Filter sheet
      await page.goto(WEB + "/shop");
      await page.getByTestId("status-catalog-empty").waitFor();
      await page.getByTestId("button-open-filters").click();
      const fsheet = page.getByRole("dialog");
      await fsheet.getByTestId("filter-brand").waitFor();
      if (width === 375) await page.screenshot({ path: `${OUT}/${lang}-${width}-filters.png` });
      await page.getByTestId("button-filters-close").click();
      await fsheet.waitFor({ state: "hidden" });
      await noOverflow(page, `${lang} ${width} shop`);
      // Favorites
      await page.getByTestId("tab-favorites").click();
      await page.getByTestId("status-favorites-empty").waitFor();
      assert.equal(await page.getByTestId("tab-favorites").getAttribute("aria-current"), "page");
      // Hero CTAs
      await page.goto(WEB + "/");
      assert.equal(await page.getByTestId("link-hero-shop").count(), 1);
      assert.equal(await page.getByTestId("link-hero-maintenance").count(), 1);
      assert.equal(await page.getByTestId("button-hero-motion").count(), 0, "reduced motion: no motion control, still poster");
      assert.deepEqual(errors, [], `page errors ${lang} ${width}`);
      await ctx.close();
    }
  } finally { await browser.close(); }
});

test("guest: desktop nav keeps every route reachable (1280)", async () => {
  const browser = await launch();
  try {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    await ctx.addInitScript(() => localStorage.setItem("fmc_analytics_consent", "denied"));
    const page = await ctx.newPage();
    await page.goto(WEB + "/");
    await page.getByTestId("button-nav-more").click();
    for (const r of ["quote", "invoice-request", "tasks", "contact", "about", "account", "referrals", "privacy"]) {
      assert.equal(await page.getByTestId(`link-more-${r}`).count(), 1, `More → /${r}`);
    }
    for (const r of ["home", "shop", "categories", "offers", "maintenance"]) assert.equal(await page.getByTestId(`link-nav-${r}`).count(), 1, `nav ${r}`);
    await ctx.close();
  } finally { await browser.close(); }
});

test("admin: Store Design Preview shows Drafts only to Super Admin; purchase/favorites disabled; no leaks", async () => {
  const db = new pg.Pool({ connectionString: process.env.DATABASE_URL! });
  const gauges = (await db.query(`SELECT p.id, json_agg(v.id ORDER BY v.sort_order, v.id) packs FROM products p JOIN product_variants v ON v.product_id=p.id
    WHERE p.name_en ILIKE '%Distance Gauge%' GROUP BY p.id ORDER BY p.id`)).rows as { id: number; packs: number[] }[];
  await db.end();
  assert.equal(gauges.length, 5);
  assert.equal(gauges.reduce((n, g) => n + g.packs.length, 0), 9);

  const guestProducts = await (await fetch(`${WEB}/api/products`)).json();
  assert.deepEqual(guestProducts, [], "guest API exposes no Draft product");

  const browser = await launch();
  try {
    // Guest is gated
    const g = await browser.newContext();
    const gp = await g.newPage();
    await gp.goto(WEB + "/admin/store-preview");
    await gp.getByTestId("input-admin-email").waitFor();
    assert.equal(await gp.getByTestId("page-store-preview").count(), 0);
    await g.close();

    for (const lang of ["ar", "en"]) {
      const ctx = await browser.newContext({ viewport: { width: lang === "ar" ? 375 : 1280, height: 900 }, reducedMotion: "reduce" });
      await ctx.addInitScript(l => { localStorage.setItem("fmc_lang", l); localStorage.setItem("fmc_analytics_consent", "denied"); }, lang);
      const page = await ctx.newPage();
      const errors: string[] = [];
      page.on("pageerror", e => errors.push(e.message));
      await page.goto(WEB + "/admin/store-preview");
      await page.getByTestId("input-admin-email").fill(process.env.ADMIN_PRIMARY_EMAIL!.trim());
      await page.getByTestId("input-admin-password").fill(process.env.ADMIN_PRIMARY_PASSWORD!);
      await page.getByTestId("button-admin-login").click();
      await page.getByTestId("page-store-preview").waitFor({ timeout: 20000 });
      await page.getByTestId("status-store-preview-draft").waitFor();
      // The counts render before the Admin product list finishes loading; wait for the loaded state instead of racing it.
      await page.waitForFunction(() => /15/.test(document.querySelector('[data-testid="text-preview-counts"]')?.textContent ?? ""), null, { timeout: 15000 }).catch(() => {});
      const counts = await page.getByTestId("text-preview-counts").innerText();
      assert.match(counts, /15/); assert.match(counts, /69/); assert.match(counts, /9/);

      await page.getByTestId("tab-preview-shop").click();
      const cards = page.locator('[data-testid^="card-product-"]');
      assert.equal(await cards.count(), 15, "15 Draft cards");
      const hearts = page.locator('[data-testid^="button-favorite-"]');
      for (let i = 0; i < await hearts.count(); i++) assert.ok(await hearts.nth(i).isDisabled(), "favorites disabled in preview");
      const carts = page.locator('[data-testid^="button-card-cart-disabled-"]');
      assert.equal(await carts.count(), 15, "every card cart button disabled");
      await page.screenshot({ path: `${OUT}/admin-${lang}-shop.png`, fullPage: true });

      await page.getByTestId("tab-preview-categories").click();
      await page.getByTestId("text-category-art-pending").waitFor();
      assert.equal(await page.locator('[data-testid^="card-category-"]').count(), 6);

      await page.getByTestId("tab-preview-product").click();
      for (const gg of gauges) {
        await page.getByTestId("select-preview-product").selectOption(String(gg.id));
        await page.getByTestId(`preview-product-${gg.id}`).waitFor();
        for (const v of gg.packs) {
          await page.getByTestId(`toggle-pack-${v}`).click();
          assert.equal(await page.getByTestId(`toggle-pack-${v}`).getAttribute("data-state"), "on");
        }
        assert.ok(await page.getByTestId("button-store-preview-cart-disabled").isDisabled());
      }
      await page.screenshot({ path: `${OUT}/admin-${lang}-product.png`, fullPage: true });
      await page.getByTestId("button-store-preview-details").click();
      await page.getByRole("dialog").getByTestId("status-preview-draft").waitFor();
      await page.getByRole("dialog").getByTestId("button-preview-close").click();

      await page.getByTestId("tab-preview-cart").click();
      assert.ok(await page.getByTestId("button-store-preview-checkout-disabled").isDisabled());

      const fav = await page.evaluate(() => localStorage.getItem("fmc_favorites_v1"));
      assert.ok(fav == null || fav === "[]", "no Draft id stored in favorites");
      await noOverflow(page, `admin preview ${lang}`);
      assert.deepEqual(errors, []);
      await ctx.close();
    }
  } finally { await browser.close(); }
  assert.deepEqual(await (await fetch(`${WEB}/api/products`)).json(), [], "still nothing public after preview");
});
