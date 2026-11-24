import { Router, type Response } from "express";
import { pool } from "@workspace/db";
import { z } from "zod/v4";
import { audit } from "../lib/admin-security";
import { SmartLifeDryRunAdapter } from "../lib/erp-adapter";

// Every route here is mounted under the central /admin requireAdmin + CSRF boundary.
const router = Router();
const slotOf = (res: Response) => (res.locals.adminSession?.slot as number | undefined) ?? null;
const bad = (res: Response) => res.status(400).json({ error: "بيانات غير صالحة / Invalid data" });

// ------------------------------------------------------------ catalog review
router.get("/admin/catalog-review", async (_req, res) => {
  const { rows } = await pool.query(`
    SELECT p.id, p.name_en AS "nameEn", p.name_ar AS "nameAr", p.status, c.name AS category, p.identity_review AS "identityReview",
      (SELECT count(*)::int FROM product_media m WHERE m.product_id = p.id) AS "mediaCount",
      ARRAY_REMOVE(ARRAY[
        CASE WHEN p.sku IS NULL THEN 'sku' END, CASE WHEN p.barcode IS NULL THEN 'barcode' END,
        CASE WHEN p.price IS NULL THEN 'price' END, CASE WHEN p.currency IS NULL THEN 'currency' END,
        CASE WHEN p.stock_qty IS NULL THEN 'stock' END, CASE WHEN p.in_stock IS NULL THEN 'availability' END,
        CASE WHEN p.vat_rate IS NULL THEN 'vat' END, CASE WHEN p.part_number IS NULL THEN 'partNumber' END,
        CASE WHEN p.product_manufacturer IS NULL THEN 'manufacturer' END, CASE WHEN p.description IS NULL THEN 'description' END
      ], NULL) AS "missingFields"
    FROM products p LEFT JOIN categories c ON c.id = p.category_id ORDER BY p.id`);
  res.json(rows);
});

router.get("/admin/compatibility", async (_req, res) => {
  const { rows } = await pool.query(`
    SELECT pc.product_id AS "productId", p.name_en AS "productName", pc.model_id AS "modelId", dm.name_en AS model,
      dmf.name_en AS manufacturer, pc.state, pc.evidence
    FROM product_compatibility pc JOIN products p ON p.id = pc.product_id
    JOIN device_models dm ON dm.id = pc.model_id JOIN device_manufacturers dmf ON dmf.id = dm.manufacturer_id
    ORDER BY p.id, dm.id`);
  res.json(rows);
});
const CompatUpdate = z.object({
  state: z.enum(["verified", "owner-supplied-unverified", "needs-review"]),
  evidence: z.string().trim().min(1).max(1000),
});
router.patch("/admin/compatibility/:productId/:modelId", async (req, res) => {
  const body = CompatUpdate.safeParse(req.body);
  const productId = Number(req.params.productId), modelId = Number(req.params.modelId);
  if (!body.success || !Number.isSafeInteger(productId) || !Number.isSafeInteger(modelId)) { bad(res); return; }
  const { rowCount } = await pool.query(
    "UPDATE product_compatibility SET state = $1, evidence = $2 WHERE product_id = $3 AND model_id = $4",
    [body.data.state, body.data.evidence, productId, modelId]);
  if (!rowCount) { res.sendStatus(404); return; }
  await audit(`compatibility-${body.data.state}`, "compatibility", "changed", slotOf(res));
  res.json({ ok: true });
});

// ------------------------------------------------------------ customers
router.get("/admin/customers", async (_req, res) => {
  const { rows } = await pool.query(`
    SELECT c.id, c.name, c.status, c.created_at AS "createdAt",
      (SELECT count(*)::int FROM customer_users u WHERE u.company_id = c.id) AS users,
      (SELECT count(*)::int FROM company_addresses a WHERE a.company_id = c.id) AS addresses,
      (SELECT count(*)::int FROM order_claims o WHERE o.company_id = c.id) AS orders,
      (SELECT coalesce(sum(amount),0)::float FROM wallet_ledger w WHERE w.company_id = c.id) AS "walletSar"
    FROM companies c ORDER BY c.id DESC LIMIT 500`);
  await audit("read", "customers", "listed", slotOf(res));
  res.json({ customerAuthConfigured: false, customers: rows });
});

// ------------------------------------------------------------ referrals / wallet
router.get("/admin/referrals", async (_req, res) => {
  const [settings, referrals, ledger] = await Promise.all([
    pool.query(`SELECT reward_sar::float AS "rewardSar", threshold_sar::float AS "thresholdSar", enabled FROM referral_settings WHERE id = 1`),
    pool.query(`SELECT r.id, a.name AS referrer, b.name AS referred, r.status, r.created_at AS "createdAt"
      FROM referrals r JOIN companies a ON a.id = r.referrer_company_id JOIN companies b ON b.id = r.referred_company_id ORDER BY r.id DESC LIMIT 500`),
    pool.query(`SELECT id, company_id AS "companyId", kind, amount::float, order_id AS "orderId", referral_id AS "referralId", note, created_at AS "createdAt"
      FROM wallet_ledger ORDER BY id DESC LIMIT 500`),
  ]);
  res.json({ settings: settings.rows[0], referrals: referrals.rows, ledger: ledger.rows });
});
const ReferralSettings = z.object({
  rewardSar: z.number().positive().max(100000),
  thresholdSar: z.number().positive().max(10_000_000),
  enabled: z.boolean(),
});
router.put("/admin/referral-settings", async (req, res) => {
  const body = ReferralSettings.safeParse(req.body);
  if (!body.success) { bad(res); return; }
  await pool.query("UPDATE referral_settings SET reward_sar = $1, threshold_sar = $2, enabled = $3, updated_at = now() WHERE id = 1",
    [body.data.rewardSar, body.data.thresholdSar, body.data.enabled]);
  await audit("referral-settings", "referrals", "changed", slotOf(res));
  res.json(body.data);
});
const Adjustment = z.object({ companyId: z.number().int().positive(), amount: z.number().refine(v => v !== 0), note: z.string().trim().min(3).max(300) });
router.post("/admin/wallet-adjustments", async (req, res) => {
  const body = Adjustment.safeParse(req.body);
  if (!body.success) { bad(res); return; }
  const key = `adjustment:${req.get("idempotency-key") ?? ""}`;
  if (!/^adjustment:[A-Za-z0-9-]{16,80}$/.test(key)) { res.status(400).json({ error: "Idempotency-Key header required" }); return; }
  const { rows } = await pool.query(`INSERT INTO wallet_ledger(company_id, kind, amount, idempotency_key, note)
    VALUES($1, 'adjustment', $2, $3, $4) ON CONFLICT (idempotency_key) DO NOTHING RETURNING id`,
    [body.data.companyId, body.data.amount, key, body.data.note]);
  await audit("wallet-adjustment", "wallet", rows.length ? "created" : "duplicate", slotOf(res));
  res.status(rows.length ? 201 : 200).json({ created: rows.length > 0 });
});

// ------------------------------------------------------------ coupons / campaigns
const Coupon = z.object({
  code: z.string().trim().toUpperCase().regex(/^[A-Z0-9-]{3,32}$/),
  campaignName: z.string().trim().min(2).max(120),
  season: z.string().trim().max(60).nullable().default(null),
  kind: z.enum(["percent", "fixed"]),
  value: z.number().positive(),
  productIds: z.array(z.number().int().positive()).max(200).nullable().default(null),
  categoryIds: z.array(z.number().int().positive()).max(50).nullable().default(null),
  minOrderSar: z.number().positive().nullable().default(null),
  startsAt: z.iso.datetime().nullable().default(null),
  endsAt: z.iso.datetime().nullable().default(null),
  usageLimit: z.number().int().positive().nullable().default(null),
  perCompanyLimit: z.number().int().positive().nullable().default(null),
  stackable: z.boolean().default(false),
  bannerAr: z.string().trim().max(200).nullable().default(null),
  bannerEn: z.string().trim().max(200).nullable().default(null),
}).refine(c => c.kind !== "percent" || c.value <= 100, "percent <= 100")
  .refine(c => !c.startsAt || !c.endsAt || c.startsAt < c.endsAt, "start before end");

router.get("/admin/coupons", async (_req, res) => {
  const { rows } = await pool.query(`SELECT c.*, c.value::float AS value, c.min_order_sar::float AS min_order_sar,
      (SELECT count(*)::int FROM coupon_redemptions r WHERE r.coupon_id = c.id) AS redemptions,
      (SELECT coalesce(sum(discount_sar),0)::float FROM coupon_redemptions r WHERE r.coupon_id = c.id) AS discount_given
    FROM coupons c ORDER BY c.id DESC`);
  res.json(rows);
});
router.post("/admin/coupons", async (req, res) => {
  const body = Coupon.safeParse(req.body);
  if (!body.success) { bad(res); return; }
  const c = body.data;
  try {
    // New campaigns are always created inactive; activation is a separate explicit admin action.
    const { rows } = await pool.query(`INSERT INTO coupons(code,campaign_name,season,kind,value,product_ids,category_ids,min_order_sar,
      starts_at,ends_at,usage_limit,per_company_limit,stackable,active,banner_ar,banner_en)
      VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,false,$14,$15) RETURNING id`,
      [c.code, c.campaignName, c.season, c.kind, c.value, c.productIds, c.categoryIds, c.minOrderSar, c.startsAt, c.endsAt,
        c.usageLimit, c.perCompanyLimit, c.stackable, c.bannerAr, c.bannerEn]);
    await audit("coupon-create", "promotions", "created", slotOf(res));
    res.status(201).json({ id: rows[0].id, active: false });
  } catch (e) {
    if ((e as { code?: string }).code === "23505") { res.status(409).json({ error: "Code already exists" }); return; }
    throw e;
  }
});
router.patch("/admin/coupons/:id/active", async (req, res) => {
  const active = z.object({ active: z.boolean() }).safeParse(req.body);
  const id = Number(req.params.id);
  if (!active.success || !Number.isSafeInteger(id)) { bad(res); return; }
  const { rowCount } = await pool.query("UPDATE coupons SET active = $1 WHERE id = $2", [active.data.active, id]);
  if (!rowCount) { res.sendStatus(404); return; }
  await audit(active.data.active ? "coupon-activate" : "coupon-deactivate", "promotions", "changed", slotOf(res));
  res.json({ id, active: active.data.active });
});

// ------------------------------------------------------------ analytics (aggregates only)
router.get("/admin/analytics", async (_req, res) => {
  const q = (s: string) => pool.query(s).then(r => r.rows);
  const [overview, events, devices, sources, products, settings] = await Promise.all([
    q(`SELECT count(DISTINCT session_id)::int AS sessions, count(DISTINCT visitor_id)::int AS visitors,
        (SELECT count(*)::int FROM (SELECT visitor_id FROM analytics_events GROUP BY 1 HAVING count(DISTINCT session_id) > 1) x) AS "returningVisitors",
        count(*) FILTER (WHERE name = 'checkout_start')::int AS "checkoutStarts",
        count(*) FILTER (WHERE name = 'checkout_complete')::int AS "checkoutCompletes",
        count(DISTINCT session_id) FILTER (WHERE name = 'cart_add')::int AS "cartSessions"
      FROM analytics_events WHERE created_at > now() - interval '30 days'`),
    q(`SELECT name, count(*)::int AS count FROM analytics_events WHERE created_at > now() - interval '30 days' GROUP BY 1 ORDER BY 2 DESC`),
    q(`SELECT coalesce(device_category,'unknown') AS device, count(DISTINCT session_id)::int AS sessions FROM analytics_events GROUP BY 1`),
    q(`SELECT coalesce(utm_source, referrer_host, 'direct') AS source, count(DISTINCT session_id)::int AS sessions FROM analytics_events GROUP BY 1 ORDER BY 2 DESC LIMIT 20`),
    q(`SELECT product_id AS "productId", count(*)::int AS views FROM analytics_events WHERE name = 'product_view' AND product_id IS NOT NULL GROUP BY 1 ORDER BY 2 DESC LIMIT 20`),
    q(`SELECT retention_days AS "retentionDays" FROM analytics_settings WHERE id = 1`),
  ]);
  res.json({ overview: overview[0], events, devices, sources, products, settings: settings[0], regionAvailable: false });
});
router.put("/admin/analytics/retention", async (req, res) => {
  const body = z.object({ retentionDays: z.number().int().min(7).max(730) }).safeParse(req.body);
  if (!body.success) { bad(res); return; }
  await pool.query("UPDATE analytics_settings SET retention_days = $1 WHERE id = 1", [body.data.retentionDays]);
  const { rowCount } = await pool.query("DELETE FROM analytics_events WHERE created_at < now() - make_interval(days => $1)", [body.data.retentionDays]);
  await audit("analytics-retention", "analytics", `purged-${rowCount ?? 0}`, slotOf(res));
  res.json({ retentionDays: body.data.retentionDays, purged: rowCount ?? 0 });
});

// ------------------------------------------------------------ ERP (dry run only)
router.get("/admin/erp/jobs", async (_req, res) => {
  const { rows } = await pool.query("SELECT * FROM erp_sync_jobs ORDER BY id DESC LIMIT 200");
  const settings = await pool.query("SELECT provider, ownership FROM erp_settings WHERE id = 1");
  res.json({ status: new SmartLifeDryRunAdapter().status(), settings: settings.rows[0], jobs: rows });
});

export default router;
