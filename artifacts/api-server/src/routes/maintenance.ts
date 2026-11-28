import { Router } from "express";
import rateLimit from "express-rate-limit";
import { RequestMaintenanceBody } from "@workspace/api-zod";
import { pool } from "@workspace/db";
import { maintenanceSchemaReady, prepareMaintenance } from "../lib/maintenance-requests";
const router = Router();
router.get("/maintenance-config", async (_req, res) => {
  res.setHeader("Cache-Control", "no-store");
  res.json({ submissionEnabled: await maintenanceSchemaReady() });
});
router.post("/maintenance-requests", rateLimit({ windowMs: 60 * 60_000, limit: 5 }), async (req, res) => {
  const parsed = RequestMaintenanceBody.safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ error: "خدمة غير متاحة أو بيانات ناقصة / Invalid service or request" }); return; }
  let request;
  try { request = prepareMaintenance(parsed.data); }
  catch { res.status(400).json({ error: "اختر جهازًا متاحًا وأدخل الاسم والجوال ووصفًا أو صور JPG/PNG/WebP (٤ م.ب للصورة، ٨ م.ب إجمالًا) / Select an available model, name, mobile and a description or valid photos (4 MB each, 8 MB total)" }); return; }
  if (!await maintenanceSchemaReady()) {
    res.status(503).json({ error: "حفظ الطلبات بانتظار اعتماد تحديث الخدمة / Request storage awaits approval of the service update" }); return;
  }
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const { rows: [row] } = await client.query(`INSERT INTO maintenance_requests(service,manufacturer,model,name,phone,message)
      VALUES($1,$2,$3,$4,$5,$6) RETURNING id,status`,
      [request.service, request.manufacturer, request.model, request.name, request.phone, request.message]);
    for (const photo of request.photos) await client.query(
      "INSERT INTO maintenance_request_photos(request_id,mime,size,data) VALUES($1,$2,$3,$4)",
      [row.id, photo.mime, photo.size, photo.data]);
    await client.query("COMMIT");
    res.setHeader("Cache-Control", "no-store");
    res.status(201).json(row);
  } catch (err) {
    await client.query("ROLLBACK");
    req.log.error({ err }, "Maintenance request save failed");
    res.status(500).json({ error: "تعذر حفظ الطلب؛ حاول مجددًا / Could not save request; please retry" });
  } finally { client.release(); }
});
/** Only Admin-approved warranty text is public. An empty list means the storefront shows a neutral "contact us" notice. */
router.get("/warranty", async (_req, res) => {
  const { rows } = await pool.query(`SELECT id, brand, scope, terms_ar AS "termsAr", terms_en AS "termsEn" FROM warranty_entries WHERE approved ORDER BY id`);
  res.json(rows);
});
export default router;
