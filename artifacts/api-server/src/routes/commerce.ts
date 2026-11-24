import { Router } from "express";
import { pool } from "@workspace/db";
import { sanitizeAnalyticsEvent } from "../lib/commerce-rules";

const router = Router();

/** Filter options for the public shop. Only published products and VERIFIED compatibility. */
router.get("/catalog-filters", async (req, res): Promise<void> => {
  try {
    const [cats, brands, makers, models] = await Promise.all([
      pool.query(`SELECT c.id, c.name AS "nameEn", c.name_ar AS "nameAr", count(p.id)::int AS "productCount"
        FROM categories c LEFT JOIN products p ON p.category_id = c.id AND p.status = 'published'
        GROUP BY c.id ORDER BY c.id`),
      pool.query(`SELECT DISTINCT product_manufacturer AS name FROM products
        WHERE status = 'published' AND product_manufacturer IS NOT NULL ORDER BY 1`),
      pool.query(`SELECT DISTINCT dmf.id, dmf.name_en AS "nameEn", dmf.name_ar AS "nameAr"
        FROM product_compatibility pc JOIN products p ON p.id = pc.product_id AND p.status = 'published'
        JOIN device_models dm ON dm.id = pc.model_id JOIN device_manufacturers dmf ON dmf.id = dm.manufacturer_id
        WHERE pc.state = 'verified' ORDER BY 2`),
      pool.query(`SELECT DISTINCT dm.id, dm.manufacturer_id AS "manufacturerId", dm.name_en AS "nameEn", dm.name_ar AS "nameAr"
        FROM product_compatibility pc JOIN products p ON p.id = pc.product_id AND p.status = 'published'
        JOIN device_models dm ON dm.id = pc.model_id WHERE pc.state = 'verified' ORDER BY 3`),
    ]);
    res.json({
      categories: cats.rows,
      productManufacturers: brands.rows.map(r => r.name),
      deviceManufacturers: makers.rows,
      deviceModels: models.rows,
    });
  } catch (err) {
    req.log.error({ err }, "Failed to load filters");
    res.status(500).json({ error: "Failed to load filters" });
  }
});

/** Privacy-conscious event intake. Unknown fields are discarded; no IP or user agent is stored. */
const recent = new Map<string, { n: number; t: number }>();
router.post("/analytics/events", async (req, res): Promise<void> => {
  if (req.body?.consent !== true) { res.status(204).end(); return; }
  // Admin sessions are never mixed into marketing analytics; customer sign-in is not configured yet.
  const ev = sanitizeAnalyticsEvent(req.body ?? {}, customerAuthConfigured() && false);
  if (!ev) { res.status(400).json({ error: "Invalid event" }); return; }
  const now = Date.now(), bucket = recent.get(ev.sessionId);
  if (bucket && now - bucket.t < 60_000 && bucket.n >= 120) { res.status(429).end(); return; }
  recent.set(ev.sessionId, bucket && now - bucket.t < 60_000 ? { n: bucket.n + 1, t: bucket.t } : { n: 1, t: now });
  if (recent.size > 50_000) recent.clear();
  await pool.query(`INSERT INTO analytics_events(visitor_id,session_id,authenticated,name,path,product_id,category_id,
    device_category,utm_source,utm_medium,utm_campaign,referrer_host,search_length)
    VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)`,
    [ev.visitorId, ev.sessionId, ev.authenticated, ev.name, ev.path, ev.productId, ev.categoryId, ev.deviceCategory,
      ev.utmSource, ev.utmMedium, ev.utmCampaign, ev.referrerHost, ev.searchLength]);
  res.status(202).end();
});

/**
 * Customer sign-in requires a verified delivery provider (email/SMS OTP). None is configured,
 * so the account area reports setup-required and guest checkout stays available. No fake OTP.
 */
export const customerAuthConfigured = () => false;
router.get("/customer/status", (_req, res): void => {
  res.json({
    authAvailable: customerAuthConfigured(),
    reason: "Customer verification provider is not configured.",
    guestCheckout: true,
  });
});

router.get("/referral/program", async (_req, res): Promise<void> => {
  const { rows } = await pool.query(`SELECT enabled, reward_sar::float AS "rewardSar", threshold_sar::float AS "thresholdSar" FROM referral_settings WHERE id = 1`);
  // Program cannot run without customer verification, so it is reported as unavailable.
  res.json({ ...rows[0], enabled: Boolean(rows[0]?.enabled) && customerAuthConfigured() });
});

export default router;
