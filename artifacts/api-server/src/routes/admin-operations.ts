import { Router } from "express";
import { db, maintenanceRequestsTable, securityAuditTable } from "@workspace/db";
import { desc, eq } from "drizzle-orm";
import { AdminUpdateMaintenanceBody, AdminUpdateMaintenanceParams } from "@workspace/api-zod";
import { SmartLifeDryRunAdapter, proposedOwnership } from "../lib/erp-adapter";
const router = Router();
// Mounted behind the central /admin boundary; no mutation endpoints for audit.
router.get("/admin/maintenance", async (_req, res) => {
  res.json(await db.select().from(maintenanceRequestsTable).orderBy(desc(maintenanceRequestsTable.id)).limit(200));
});
router.patch("/admin/maintenance/:id", async (req, res) => {
  const body = AdminUpdateMaintenanceBody.safeParse(req.body);
  const params = AdminUpdateMaintenanceParams.safeParse(req.params);
  if (!body.success || !params.success) { res.status(400).json({ error: "بيانات غير صالحة / Invalid data" }); return; }
  const [row] = await db.update(maintenanceRequestsTable).set(body.data).where(eq(maintenanceRequestsTable.id, params.data.id)).returning();
  if (!row) { res.sendStatus(404); return; }
  res.json(row);
});
router.get("/admin/audit", async (_req, res) => {
  res.json(await db.select().from(securityAuditTable).orderBy(desc(securityAuditTable.id)).limit(200));
});
router.get("/admin/erp", (_req, res) => {
  res.json({ ...new SmartLifeDryRunAdapter().status(), version: "v1.0", ownership: proposedOwnership, liveWritesEnabled: false });
});
export default router;
