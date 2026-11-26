import { Router } from "express";
import { db, categoriesTable, productsTable } from "@workspace/db";
import { and, count, eq } from "drizzle-orm";

export function createCategoriesRouter(preview = false) {
const router = Router();
if (preview) router.use((_req, res, next) => { res.setHeader("Cache-Control", "private, no-store"); res.setHeader("Vary", "Cookie"); next(); });

router.get("/categories", async (req, res) => {
  try {
    const categories = await db.select({
      id: categoriesTable.id, name: categoriesTable.name, slug: categoriesTable.slug,
      icon: categoriesTable.icon, description: categoriesTable.description,
      productCount: count(productsTable.id),
    }).from(categoriesTable)
      .leftJoin(productsTable, and(eq(productsTable.categoryId, categoriesTable.id), eq(productsTable.status, preview ? "draft" : "published")))
      .groupBy(categoriesTable.id).orderBy(categoriesTable.id);
    res.json(categories);
  } catch (err) {
    req.log.error({ err }, "Failed to list categories");
    res.status(500).json({ error: "Failed to list categories" });
  }
});

return router;
}
export default createCategoriesRouter();
