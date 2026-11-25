import { Router } from "express";
import rateLimit from "express-rate-limit";
import { RequestMaintenanceBody } from "@workspace/api-zod";
import { db, maintenanceRequestsTable, pool } from "@workspace/db";
const router = Router();
router.post("/maintenance-requests", rateLimit({ windowMs: 60 * 60_000, limit: 5 }), async (req, res) => {
  const parsed = RequestMaintenanceBody.safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ error: "خدمة غير متاحة أو بيانات ناقصة / Invalid service or request" }); return; }
  const [row] = await db.insert(maintenanceRequestsTable).values(parsed.data).returning({ id: maintenanceRequestsTable.id, status: maintenanceRequestsTable.status });
  res.status(201).json(row);
});
/** Only Admin-approved warranty text is public. An empty list means the storefront shows a neutral "contact us" notice. */
router.get("/warranty", async (_req, res) => {
  const { rows } = await pool.query(`SELECT id, brand, scope, terms_ar AS "termsAr", terms_en AS "termsEn" FROM warranty_entries WHERE approved ORDER BY id`);
  res.json(rows);
});
export default router;
