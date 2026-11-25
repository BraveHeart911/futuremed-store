import { Router, type Response } from "express";
import { pool } from "@workspace/db";
import { z } from "zod/v4";
import { audit } from "../lib/admin-security";
import { SmartLifeDryRunAdapter } from "../lib/erp-adapter";
import { appendLedger, withTransaction, WalletError } from "../lib/wallet";
import { adHocExternalId, buildErpPreview, type ErpSourceLine } from "../lib/erp-preview";
import { applyAttempt, mockAck, OutboxError, reconcile, type AttemptOutcome } from "../lib/erp-outbox";
import { toHalalas } from "../lib/commerce-rules";

// Every route here is mounted under the central /admin requireAdmin + CSRF boundary.
const router = Router();
const slotOf = (res: Response) => (res.locals.adminSession?.slot as number | undefined) ?? null;
const bad = (res: Response) => res.status(400).json({ error: "بيانات غير صالحة / Invalid data" });

// ------------------------------------------------------------ catalog review
router.get("/admin/catalog-review", async (_req, res) => {
  const [products, variants, mappings] = await Promise.all([
    pool.query(`
    SELECT p.id, p.name_en AS "nameEn", p.name_ar AS "nameAr", p.status, c.name AS category, p.identity_review AS "identityReview",
      p.price_tax_inclusion AS "priceTaxInclusion", p.vat_rate::float AS "vatRate", p.sales_unit AS "salesUnit",
      (SELECT count(*)::int FROM product_media m WHERE m.product_id = p.id) AS "mediaCount",
      ARRAY_REMOVE(ARRAY[
        CASE WHEN p.sku IS NULL THEN 'sku' END,
        CASE WHEN p.barcode IS NULL AND NOT EXISTS (SELECT 1 FROM product_variants v WHERE v.product_id = p.id AND v.active) THEN 'barcode' END,
        CASE WHEN p.price IS NULL AND NOT EXISTS (SELECT 1 FROM product_variants v WHERE v.product_id = p.id AND v.active) THEN 'price' END,
        CASE WHEN p.currency IS NULL AND NOT EXISTS (SELECT 1 FROM product_variants v WHERE v.product_id = p.id AND v.active) THEN 'currency' END,
        CASE WHEN p.stock_qty IS NULL THEN 'stock' END, CASE WHEN p.in_stock IS NULL THEN 'availability' END,
        CASE WHEN p.vat_rate IS NULL AND NOT EXISTS (SELECT 1 FROM product_variants v WHERE v.product_id = p.id AND v.active) THEN 'vat' END,
        CASE WHEN EXISTS (SELECT 1 FROM product_variants v WHERE v.product_id = p.id AND v.active AND v.available_for_sale IS NULL) THEN 'variantAvailability' END,
        CASE WHEN p.part_number IS NULL THEN 'partNumber' END,
        CASE WHEN p.product_manufacturer IS NULL THEN 'manufacturer' END, CASE WHEN p.description IS NULL THEN 'description' END
      ], NULL) AS "missingFields"
    FROM products p LEFT JOIN categories c ON c.id = p.category_id ORDER BY p.id`),
    pool.query(`SELECT v.id, v.product_id AS "productId", v.pack_label AS "packLabel", v.pack_quantity AS "packQuantity", v.barcode,
        v.price::float AS price, v.currency, v.vat_rate::float AS "vatRate", v.sales_unit AS "salesUnit",
        v.price_tax_inclusion AS "priceTaxInclusion", v.active, v.available_for_sale AS "availableForSale",
        m.source_row AS "sourceRow", m.mapping_status AS "mappingStatus"
      FROM product_variants v LEFT JOIN catalog_source_mappings m ON m.variant_id = v.id ORDER BY v.product_id, v.sort_order, v.id`),
    // Barcodes are text and returned exactly as stored, so leading zeros (e.g. 04843665) are preserved.
    pool.query(`SELECT id, mapping_key AS "mappingKey", product_id AS "productId", variant_id AS "variantId", source_system AS "sourceSystem",
        source_file AS "sourceFile", source_sheet AS "sourceSheet", source_row AS "sourceRow", source_barcode AS "sourceBarcode",
        source_name AS "sourceName", source_price::float AS "sourcePrice", source_currency AS "sourceCurrency", source_unit AS "sourceUnit",
        source_vat_rate::float AS "sourceVatRate", mapping_status AS "mappingStatus", note
      FROM catalog_source_mappings ORDER BY product_id NULLS LAST, source_row NULLS LAST, id`),
  ]);
  const rows = products.rows.map(p => ({
    ...p,
    variants: variants.rows.filter(v => v.productId === p.id),
    mappings: mappings.rows.filter(m => m.productId === p.id && m.variantId == null),
  }));
  // Read-only: there is intentionally no approve/apply endpoint for NEEDS_OWNER_CONFIRMATION rows.
  res.json({ products: rows, excluded: mappings.rows.filter(m => m.mappingStatus === "EXCLUDED") });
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
  try {
    const r = await withTransaction(c => appendLedger(c, { companyId: body.data.companyId, kind: "adjustment", amount: body.data.amount, idempotencyKey: key, note: body.data.note }));
    await audit("wallet-adjustment", "wallet", r.created ? "created" : "duplicate", slotOf(res));
    res.status(r.created ? 201 : 200).json({ created: r.created, balance: r.balance });
  } catch (e) {
    if (e instanceof WalletError) {
      await audit("wallet-adjustment", "wallet", `rejected-${e.code}`, slotOf(res));
      res.status(e.code === "company_not_found" ? 404 : 422).json({ error: e.message, code: e.code }); return;
    }
    throw e;
  }
});

// ------------------------------------------------------------ coupons / campaigns
const CouponBase = z.object({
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
});
const Coupon = CouponBase.refine(c => c.kind !== "percent" || c.value <= 100, "percent <= 100")
  .refine(c => !c.startsAt || !c.endsAt || c.startsAt < c.endsAt, "start before end");

router.get("/admin/coupons", async (req, res) => {
  const includeArchived = req.query.archived === "1";
  const { rows } = await pool.query(`SELECT c.*, c.value::float AS value, c.min_order_sar::float AS min_order_sar,
      (SELECT count(*)::int FROM coupon_redemptions r WHERE r.coupon_id = c.id) AS redemptions,
      (SELECT coalesce(sum(discount_sar),0)::float FROM coupon_redemptions r WHERE r.coupon_id = c.id) AS discount_given
    FROM coupons c WHERE $1::boolean OR c.archived_at IS NULL ORDER BY c.id DESC`, [includeArchived]);
  res.json(rows);
});

/**
 * Redemption report over a date range (redemption time). "Qualifying" = the order is paid and not cancelled/refunded.
 * Totals come from the immutable redemption rows, so later coupon edits never change historical figures.
 */
router.get("/admin/coupons/report", async (req, res) => {
  const range = z.object({ from: z.iso.date().optional(), to: z.iso.date().optional() }).safeParse(req.query);
  if (!range.success || (range.data.from && range.data.to && range.data.from > range.data.to)) { bad(res); return; }
  const { rows } = await pool.query(`SELECT c.id, c.code, c.campaign_name AS "campaignName", c.active, c.archived_at AS "archivedAt",
      count(r.id)::int AS redemptions,
      count(DISTINCT r.order_id) FILTER (WHERE o.payment_status = 'paid' AND o.status NOT IN ('cancelled','refunded','reversed'))::int AS "qualifyingOrders",
      coalesce(sum(r.discount_sar),0)::float AS "totalDiscount",
      coalesce(sum(r.discount_sar) FILTER (WHERE o.payment_status = 'paid' AND o.status NOT IN ('cancelled','refunded','reversed')),0)::float AS "qualifyingDiscount"
    FROM coupons c
    LEFT JOIN coupon_redemptions r ON r.coupon_id = c.id
      AND ($1::date IS NULL OR r.created_at >= $1::date) AND ($2::date IS NULL OR r.created_at < $2::date + 1)
    LEFT JOIN orders o ON o.id = r.order_id
    GROUP BY c.id ORDER BY c.id DESC`, [range.data.from ?? null, range.data.to ?? null]);
  res.json({ from: range.data.from ?? null, to: range.data.to ?? null, rows });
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
  const { rowCount } = await pool.query("UPDATE coupons SET active = $1 WHERE id = $2 AND archived_at IS NULL", [active.data.active, id]);
  if (!rowCount) { res.status(404).json({ error: "Coupon not found or archived" }); return; }
  await audit(active.data.active ? "coupon-activate" : "coupon-deactivate", "promotions", "changed", slotOf(res));
  res.json({ id, active: active.data.active });
});

// Edit: merged with the current row and re-validated as a whole. Active state is NOT editable here.
// The code becomes immutable once redeemed, so reports and snapshots keep a stable reference.
router.patch("/admin/coupons/:id", async (req, res) => {
  const id = Number(req.params.id);
  const patch = CouponBase.partial().strict().safeParse(req.body);
  if (!patch.success || !Number.isSafeInteger(id)) { bad(res); return; }
  try {
    const out = await withTransaction(async c => {
      const cur = (await c.query(`SELECT *, value::float AS value, min_order_sar::float AS min_order_sar,
          (SELECT count(*)::int FROM coupon_redemptions r WHERE r.coupon_id = coupons.id) AS redemptions FROM coupons WHERE id = $1 FOR UPDATE`, [id])).rows[0];
      if (!cur) return { status: 404, error: "Coupon not found" };
      if (cur.archived_at) return { status: 409, error: "Archived coupons cannot be edited" };
      const iso = (d: Date | null) => (d ? d.toISOString() : null);
      const merged = Coupon.safeParse({
        code: cur.code, campaignName: cur.campaign_name, season: cur.season, kind: cur.kind, value: cur.value,
        productIds: cur.product_ids, categoryIds: cur.category_ids, minOrderSar: cur.min_order_sar,
        startsAt: iso(cur.starts_at), endsAt: iso(cur.ends_at), usageLimit: cur.usage_limit, perCompanyLimit: cur.per_company_limit,
        stackable: cur.stackable, bannerAr: cur.banner_ar, bannerEn: cur.banner_en, ...req.body,
      });
      if (!merged.success) return { status: 400, error: "بيانات غير صالحة / Invalid data" };
      const m = merged.data;
      if (m.code !== cur.code && cur.redemptions > 0) return { status: 409, error: "The code of a redeemed coupon cannot change" };
      if (m.usageLimit != null && m.usageLimit < cur.redemptions) return { status: 409, error: "Usage limit is below existing redemptions" };
      await c.query(`UPDATE coupons SET code=$2, campaign_name=$3, season=$4, kind=$5, value=$6, product_ids=$7, category_ids=$8, min_order_sar=$9,
          starts_at=$10, ends_at=$11, usage_limit=$12, per_company_limit=$13, stackable=$14, banner_ar=$15, banner_en=$16 WHERE id=$1`,
        [id, m.code, m.campaignName, m.season, m.kind, m.value, m.productIds, m.categoryIds, m.minOrderSar, m.startsAt, m.endsAt,
          m.usageLimit, m.perCompanyLimit, m.stackable, m.bannerAr, m.bannerEn]);
      return { status: 200 };
    });
    if (out.status !== 200) { res.status(out.status).json({ error: out.error }); return; }
    await audit("coupon-edit", "promotions", "changed", slotOf(res));
    res.json({ id });
  } catch (e) {
    if ((e as { code?: string }).code === "23505") { res.status(409).json({ error: "Code already exists" }); return; }
    throw e;
  }
});

// Archive instead of delete: the coupon stops working immediately, history and reports keep referencing it.
router.post("/admin/coupons/:id/archive", async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isSafeInteger(id)) { bad(res); return; }
  const { rowCount } = await pool.query("UPDATE coupons SET archived_at = coalesce(archived_at, now()), active = false WHERE id = $1", [id]);
  if (!rowCount) { res.sendStatus(404); return; }
  await audit("coupon-archive", "promotions", "changed", slotOf(res));
  res.json({ id, archived: true, active: false });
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

const ErpPreviewBody = z.union([
  z.object({ orderId: z.number().int().positive() }).strict(),
  z.object({ lines: z.array(z.object({ productId: z.number().int().positive(), variantId: z.number().int().positive().nullable().default(null),
    quantity: z.number().int().positive().max(10000) }).strict()).min(1).max(50) }).strict(),
]);
type PreviewInput = { orderId: number } | { lines: { productId: number; variantId: number | null; quantity: number }[] };
/** Builds and validates a dry-run payload from server data. Returns null when the order does not exist. */
async function previewFor(input: PreviewInput) {
  let identity: { externalId: string; revision: number };
  let requested: { productId: number; variantId: number | null; quantity: number; snapshot?: Record<string, unknown> }[];
  if ("orderId" in input) {
    const o = (await pool.query("SELECT order_number FROM orders WHERE id = $1", [input.orderId])).rows[0];
    if (!o) return null;
    const items = (await pool.query(`SELECT product_id, variant_id, quantity, product_name, barcode, pack_label, pack_quantity, sales_unit,
        price::float, currency, vat_rate::float, price_tax_inclusion FROM order_items WHERE order_id = $1 ORDER BY id`, [input.orderId])).rows;
    identity = { externalId: o.order_number, revision: 0 };
    // Orders use their immutable line snapshot, not today's catalog values.
    requested = items.map(i => ({ productId: i.product_id, variantId: i.variant_id, quantity: i.quantity, snapshot: i }));
  } else {
    requested = input.lines;
    identity = { externalId: adHocExternalId(requested), revision: 0 };
  }
  const lines: ErpSourceLine[] = [];
  const extraErrors: { line: number | null; field: string; message: string }[] = [];
  for (const [i, r] of requested.entries()) {
    const p = (await pool.query(`SELECT p.name_en, p.barcode, p.pack_label, p.pack_quantity, p.sales_unit, p.price::float, p.currency,
        p.vat_rate::float, p.price_tax_inclusion FROM products p WHERE p.id = $1`, [r.productId])).rows[0];
    const v = r.variantId == null ? null : (await pool.query(`SELECT product_id, pack_label, pack_quantity, barcode, price::float, currency, vat_rate::float,
        sales_unit, price_tax_inclusion FROM product_variants WHERE id = $1`, [r.variantId])).rows[0];
    const m = (await pool.query(`SELECT mapping_key, mapping_status, source_row, source_barcode FROM catalog_source_mappings
        WHERE product_id = $1 AND variant_id IS NOT DISTINCT FROM $2 ORDER BY (mapping_status = 'APPLIED') DESC, id LIMIT 1`, [r.productId, r.variantId])).rows[0];
    if (!p) extraErrors.push({ line: i + 1, field: "productId", message: "Product not found" });
    if (r.variantId != null && !v) extraErrors.push({ line: i + 1, field: "variantId", message: "Pack not found" });
    if (!p) { lines.push({ lineNo: i + 1, productId: r.productId, variantId: r.variantId, quantity: r.quantity, name: "", barcode: null, packLabel: null, packQuantity: null, salesUnit: null, price: null, currency: null, vatRate: null, priceTaxInclusion: null, mapping: null }); continue; }
    const src = (r.snapshot ?? (v ?? p)) as Record<string, any>;
    const variantMismatch = v != null && v.product_id !== r.productId;
    if (variantMismatch) extraErrors.push({ line: i + 1, field: "variantId", message: "Pack does not belong to this product" });
    const treatment = (s: string | null | undefined) => (s === "inclusive" || s === "exclusive" ? s : null);
    lines.push({
      lineNo: i + 1, productId: r.productId, variantId: r.variantId, quantity: r.quantity, name: p.name_en,
      barcode: variantMismatch ? null : src.barcode ?? null, packLabel: src.pack_label ?? null, packQuantity: src.pack_quantity ?? null,
      salesUnit: src.sales_unit ?? null, price: src.price ?? null, currency: src.currency ?? null, vatRate: src.vat_rate ?? null,
      priceTaxInclusion: r.snapshot ? (src.price_tax_inclusion ?? null) : (treatment(v?.price_tax_inclusion) ?? p.price_tax_inclusion),
      mapping: m && !variantMismatch ? { key: m.mapping_key, status: m.mapping_status, sourceRow: m.source_row, sourceBarcode: m.source_barcode } : null,
    });
  }
  const preview = buildErpPreview(identity, lines);
  preview.errors.unshift(...extraErrors);
  return { ...preview, valid: preview.errors.length === 0 };
}

/** Dry-run only: builds and validates the payload from server data. No HTTP call, no queue row, no order is created. */
router.post("/admin/erp/preview", async (req, res) => {
  const body = ErpPreviewBody.safeParse(req.body);
  if (!body.success) { bad(res); return; }
  const preview = await previewFor(body.data);
  if (!preview) { res.status(404).json({ error: "Order not found" }); return; }
  await audit("erp-preview", "erp", preview.valid ? "valid" : "invalid", slotOf(res));
  res.json(preview);
});

// ------------------------------------------------------------ ERP outbox (development dry-run; nothing is ever sent)
/** Queues an order snapshot: previewed when the payload is valid, blocked (with field errors) otherwise. Idempotent per order revision. */
router.post("/admin/erp/outbox", async (req, res) => {
  const body = z.object({ orderId: z.number().int().positive() }).strict().safeParse(req.body);
  if (!body.success) { bad(res); return; }
  const preview = await previewFor(body.data);
  if (!preview) { res.status(404).json({ error: "Order not found" }); return; }
  const existing = (await pool.query("SELECT * FROM erp_sync_jobs WHERE idempotency_key = $1", [preview.idempotencyKey])).rows[0];
  if (existing) { res.json({ job: existing, created: false }); return; }
  const status = preview.valid ? "previewed" : "blocked";
  const { rows } = await pool.query(`INSERT INTO erp_sync_jobs(provider, entity, external_id, idempotency_key, status, order_id, revision, payload, last_error)
    VALUES('smartlife','order',$1,$2,$3,$4,$5,$6,$7) RETURNING *`,
    [preview.payload.externalId, preview.idempotencyKey, status, body.data.orderId, preview.payload.revision,
      JSON.stringify({ payload: preview.payload, errors: preview.errors, totals: preview.totals }),
      preview.valid ? null : preview.errors.map(e => `${e.line ?? "-"}:${e.field}`).join(", ").slice(0, 500)]);
  await audit("erp-outbox-enqueue", "erp", status, slotOf(res));
  res.status(201).json({ job: rows[0], created: true });
});

/** Dry-run retry simulator: applies a mocked Smart Life outcome. No network call exists. */
router.post("/admin/erp/outbox/:id/simulate", async (req, res) => {
  const id = Number(req.params.id);
  const body = z.object({ outcome: z.enum(["ack", "ack_mismatch", "transient_error", "permanent_error"]) }).strict().safeParse(req.body);
  if (!body.success || !Number.isSafeInteger(id)) { bad(res); return; }
  try {
    const out = await withTransaction(async c => {
      const job = (await c.query("SELECT * FROM erp_sync_jobs WHERE id = $1 FOR UPDATE", [id])).rows[0];
      if (!job) return null;
      const p = job.payload?.payload;
      const outcome: AttemptOutcome = body.data.outcome === "transient_error" ? { kind: "transient_error", message: "Simulated timeout (dry-run)" }
        : body.data.outcome === "permanent_error" ? { kind: "permanent_error", message: "Simulated validation rejection (dry-run)" }
        : { kind: "ack", ack: mockAck({ externalId: p.externalId, revision: p.revision, idempotencyKey: job.idempotency_key, lines: p.lines }, id, body.data.outcome === "ack_mismatch" ? "quantity" : null) };
      const t = applyAttempt({ status: job.status, attempts: job.attempts, maxAttempts: job.max_attempts, nextAttemptAt: req.query.force === "1" ? null : job.next_attempt_at }, outcome, new Date());
      const { rows } = await c.query(`UPDATE erp_sync_jobs SET status=$2, attempts=$3, next_attempt_at=$4, last_error=$5, ack=coalesce($6, ack), updated_at=now()
        WHERE id=$1 RETURNING *`, [id, t.status, t.attempts, t.nextAttemptAt, t.lastError, t.ack ? JSON.stringify(t.ack) : null]);
      return rows[0];
    });
    if (!out) { res.sendStatus(404); return; }
    await audit("erp-outbox-simulate", "erp", out.status, slotOf(res));
    res.json({ job: out, sent: false });
  } catch (e) {
    if (e instanceof OutboxError) { res.status(409).json({ error: e.message, code: e.code }); return; }
    throw e;
  }
});

/** Reconciliation report: compares each acknowledged job with the order's immutable snapshot. Matched jobs become reconciled. */
router.post("/admin/erp/reconcile", async (req, res) => {
  // Explicit confirmation: an empty body never changes job statuses.
  if (!z.object({ confirm: z.literal(true) }).strict().safeParse(req.body).success) { bad(res); return; }
  const jobs = (await pool.query("SELECT * FROM erp_sync_jobs WHERE ack IS NOT NULL AND status = 'previewed' ORDER BY id")).rows;
  const report = [];
  for (const job of jobs) {
    const items = (await pool.query("SELECT barcode, quantity, price::text FROM order_items WHERE order_id = $1 ORDER BY id", [job.order_id])).rows;
    const r = reconcile({ externalId: job.external_id, revision: job.revision, idempotencyKey: job.idempotency_key,
      lines: items.map(i => ({ barcode: i.barcode, quantity: i.quantity, unitPriceMinor: i.price == null ? null : toHalalas(i.price) })) }, job.ack);
    await pool.query(`UPDATE erp_sync_jobs SET status=$2, reconciled_at=CASE WHEN $3 THEN now() ELSE reconciled_at END, last_error=$4, updated_at=now() WHERE id=$1`,
      [job.id, r.matched ? "reconciled" : "failed", r.matched, r.matched ? null : `Reconciliation mismatch: ${r.mismatches.map(m => m.field).join(", ")}`.slice(0, 500)]);
    report.push({ jobId: job.id, orderId: job.order_id, externalId: job.external_id, ...r });
  }
  await audit("erp-reconcile", "erp", `checked-${report.length}`, slotOf(res));
  res.json({ checked: report.length, reconciled: report.filter(r => r.matched).length, report, sent: false });
});

export default router;
