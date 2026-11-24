import { Router } from "express";
import { eq } from "drizzle-orm";
import { db, adminTasksTable, offersTable, ordersTable, productsTable } from "@workspace/db";
import {
  AdminCreateOfferBody,
  AdminCreateTaskBody,
  AdminDeleteOfferParams,
  AdminDeleteTaskParams,
  AdminUpdateOfferBody,
  AdminUpdateOfferParams,
  AdminUpdateTaskBody,
  AdminUpdateTaskParams,
} from "@workspace/api-zod";

const router = Router();

async function offerResponse(id: number) {
  const [row] = await db.select({
    id: offersTable.id, titleAr: offersTable.titleAr, titleEn: offersTable.titleEn,
    descriptionAr: offersTable.descriptionAr, descriptionEn: offersTable.descriptionEn,
    productId: offersTable.productId, productName: productsTable.name, productPrice: productsTable.price,
    imageUrl: offersTable.imageUrl, enabled: offersTable.enabled, startsAt: offersTable.startsAt,
    endsAt: offersTable.endsAt, createdAt: offersTable.createdAt, updatedAt: offersTable.updatedAt,
  }).from(offersTable).innerJoin(productsTable, eq(offersTable.productId, productsTable.id)).where(eq(offersTable.id, id));
  return row ? { ...row, productPrice: Number(row.productPrice), startsAt: row.startsAt?.toISOString() ?? null, endsAt: row.endsAt?.toISOString() ?? null, createdAt: row.createdAt.toISOString(), updatedAt: row.updatedAt.toISOString() } : null;
}

router.get("/admin/offers", async (_req, res): Promise<void> => {
  const rows = await db.select({ id: offersTable.id }).from(offersTable).orderBy(offersTable.id);
  res.json((await Promise.all(rows.map((row) => offerResponse(row.id)))).filter(Boolean));
});

router.post("/admin/offers", async (req, res): Promise<void> => {
  const body = AdminCreateOfferBody.safeParse(req.body);
  if (!body.success || (body.data.startsAt && body.data.endsAt && body.data.startsAt >= body.data.endsAt)) {
    res.status(400).json({ error: "Invalid offer data or date range" }); return;
  }
  const [product] = await db.select({ id: productsTable.id }).from(productsTable).where(eq(productsTable.id, body.data.productId));
  if (!product) { res.status(400).json({ error: "Product not found" }); return; }
  const [offer] = await db.insert(offersTable).values({ ...body.data, enabled: body.data.enabled ?? true }).returning();
  res.status(201).json(await offerResponse(offer.id));
});

router.patch("/admin/offers/:id", async (req, res): Promise<void> => {
  const params = AdminUpdateOfferParams.safeParse(req.params);
  const body = AdminUpdateOfferBody.safeParse(req.body);
  if (!params.success || !body.success) { res.status(400).json({ error: "Invalid request" }); return; }
  if (body.data.productId !== undefined) {
    const [product] = await db.select({ id: productsTable.id }).from(productsTable).where(eq(productsTable.id, body.data.productId));
    if (!product) { res.status(400).json({ error: "Product not found" }); return; }
  }
  const [current] = await db.select().from(offersTable).where(eq(offersTable.id, params.data.id));
  if (!current) { res.status(404).json({ error: "Offer not found" }); return; }
  const startsAt = body.data.startsAt === undefined ? current.startsAt : body.data.startsAt;
  const endsAt = body.data.endsAt === undefined ? current.endsAt : body.data.endsAt;
  if (startsAt && endsAt && startsAt >= endsAt) { res.status(400).json({ error: "Invalid offer date range" }); return; }
  await db.update(offersTable).set(body.data).where(eq(offersTable.id, params.data.id));
  res.json(await offerResponse(params.data.id));
});

router.delete("/admin/offers/:id", async (req, res): Promise<void> => {
  const params = AdminDeleteOfferParams.safeParse(req.params);
  if (!params.success) { res.status(400).json({ error: "Invalid id" }); return; }
  const deleted = await db.delete(offersTable).where(eq(offersTable.id, params.data.id)).returning();
  if (!deleted.length) { res.status(404).json({ error: "Offer not found" }); return; }
  res.sendStatus(204);
});

router.get("/admin/tasks", async (_req, res): Promise<void> => {
  const tasks = await db.select().from(adminTasksTable).orderBy(adminTasksTable.createdAt);
  res.json(tasks.map((task) => ({ ...task, createdAt: task.createdAt.toISOString(), updatedAt: task.updatedAt.toISOString() })).reverse());
});

router.post("/admin/tasks", async (req, res): Promise<void> => {
  const body = AdminCreateTaskBody.safeParse(req.body);
  if (!body.success) { res.status(400).json({ error: "Invalid task data" }); return; }
  if (body.data.orderId != null) {
    const [order] = await db.select({ id: ordersTable.id }).from(ordersTable).where(eq(ordersTable.id, body.data.orderId));
    if (!order) { res.status(400).json({ error: "Order not found" }); return; }
  }
  const [task] = await db.insert(adminTasksTable).values({ ...body.data, completed: body.data.completed ?? false }).returning();
  res.status(201).json({ ...task, createdAt: task.createdAt.toISOString(), updatedAt: task.updatedAt.toISOString() });
});

router.patch("/admin/tasks/:id", async (req, res): Promise<void> => {
  const params = AdminUpdateTaskParams.safeParse(req.params);
  const body = AdminUpdateTaskBody.safeParse(req.body);
  if (!params.success || !body.success) { res.status(400).json({ error: "Invalid request" }); return; }
  if (Object.values(body.data).every(v => v === undefined)) { res.status(400).json({ error: "No changes supplied" }); return; }
  if (body.data.orderId != null) {
    const [order] = await db.select({ id: ordersTable.id }).from(ordersTable).where(eq(ordersTable.id, body.data.orderId));
    if (!order) { res.status(400).json({ error: "Order not found" }); return; }
  }
  const [task] = await db.update(adminTasksTable).set(body.data).where(eq(adminTasksTable.id, params.data.id)).returning();
  if (!task) { res.status(404).json({ error: "Task not found" }); return; }
  res.json({ ...task, createdAt: task.createdAt.toISOString(), updatedAt: task.updatedAt.toISOString() });
});

router.delete("/admin/tasks/:id", async (req, res): Promise<void> => {
  const params = AdminDeleteTaskParams.safeParse(req.params);
  if (!params.success) { res.status(400).json({ error: "Invalid id" }); return; }
  const deleted = await db.delete(adminTasksTable).where(eq(adminTasksTable.id, params.data.id)).returning();
  if (!deleted.length) { res.status(404).json({ error: "Task not found" }); return; }
  res.sendStatus(204);
});

export default router;