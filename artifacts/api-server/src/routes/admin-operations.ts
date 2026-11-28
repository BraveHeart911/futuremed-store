import { Router } from "express";
import { db, maintenanceRequestsTable, securityAuditTable, pool } from "@workspace/db";
import { desc, eq } from "drizzle-orm";
import { AdminUpdateMaintenanceBody, AdminUpdateMaintenanceParams } from "@workspace/api-zod";
import { SmartLifeDryRunAdapter, proposedOwnership } from "../lib/erp-adapter";
import { listMaintenance, maintenanceSchemaReady } from "../lib/maintenance-requests";
const router = Router();
// Mounted behind the central /admin boundary; no mutation endpoints for audit.
router.get("/admin/maintenance", async (_req, res) => {
  res.setHeader("Cache-Control", "private, no-store");
  res.json(await listMaintenance());
});
router.get("/admin/maintenance/:id/photos/:photoId", async (req, res) => {
  res.setHeader("Cache-Control", "private, no-store");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Robots-Tag", "noindex, nofollow, noarchive");
  res.setHeader("Cross-Origin-Resource-Policy", "same-origin");
  const id = Number(req.params.id), photoId = Number(req.params.photoId);
  if (!Number.isSafeInteger(id) || id < 1 || !Number.isSafeInteger(photoId) || photoId < 1 ||
    !await maintenanceSchemaReady()) { res.sendStatus(404); return; }
  const { rows: [photo] } = await pool.query(
    "SELECT mime,data FROM maintenance_request_photos WHERE id=$1 AND request_id=$2", [photoId, id]);
  if (!photo) { res.sendStatus(404); return; }
  res.setHeader("Content-Disposition", `inline; filename="maintenance-${id}-${photoId}"`);
  res.type(photo.mime).send(photo.data);
});
router.patch("/admin/maintenance/:id", async (req, res) => {
  const body = AdminUpdateMaintenanceBody.safeParse(req.body);
  const params = AdminUpdateMaintenanceParams.safeParse(req.params);
  if (!body.success || !params.success) { res.status(400).json({ error: "بيانات غير صالحة / Invalid data" }); return; }
  const [row] = await db.update(maintenanceRequestsTable).set(body.data).where(eq(maintenanceRequestsTable.id, params.data.id)).returning({ id: maintenanceRequestsTable.id });
  if (!row) { res.sendStatus(404); return; }
  res.setHeader("Cache-Control", "private, no-store");
  res.json((await listMaintenance(row.id))[0]);
});
router.get("/admin/audit", async (_req, res) => {
  res.json(await db.select().from(securityAuditTable).orderBy(desc(securityAuditTable.id)).limit(200));
});
router.get("/admin/erp", (_req, res) => {
  res.json({ ...new SmartLifeDryRunAdapter().status(), version: "v1.0", ownership: proposedOwnership, liveWritesEnabled: false });
});
export default router;
