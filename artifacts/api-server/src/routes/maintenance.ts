import { Router } from "express";
import rateLimit from "express-rate-limit";
import { RequestMaintenanceBody } from "@workspace/api-zod";
import { db, maintenanceRequestsTable } from "@workspace/db";
const router = Router();
router.post("/maintenance-requests", rateLimit({ windowMs: 60 * 60_000, limit: 5 }), async (req, res) => {
  const parsed = RequestMaintenanceBody.safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ error: "خدمة غير متاحة أو بيانات ناقصة / Invalid service or request" }); return; }
  const [row] = await db.insert(maintenanceRequestsTable).values(parsed.data).returning({ id: maintenanceRequestsTable.id, status: maintenanceRequestsTable.status });
  res.status(201).json(row);
});
export default router;
