import { Router } from "express";
import { and, eq, gte, isNull, lte, or } from "drizzle-orm";
import { db, offersTable, productsTable } from "@workspace/db";

const router = Router();

router.get("/offers", async (req, res): Promise<void> => {
  try {
    const now = new Date();
    const rows = await db
      .select({
        id: offersTable.id,
        titleAr: offersTable.titleAr,
        titleEn: offersTable.titleEn,
        descriptionAr: offersTable.descriptionAr,
        descriptionEn: offersTable.descriptionEn,
        productId: offersTable.productId,
        productName: productsTable.name,
        productPrice: productsTable.price,
        imageUrl: offersTable.imageUrl,
        enabled: offersTable.enabled,
        startsAt: offersTable.startsAt,
        endsAt: offersTable.endsAt,
        createdAt: offersTable.createdAt,
        updatedAt: offersTable.updatedAt,
      })
      .from(offersTable)
      .innerJoin(productsTable, eq(offersTable.productId, productsTable.id))
      .where(and(eq(productsTable.status, "published"), eq(offersTable.enabled, true), or(isNull(offersTable.startsAt), lte(offersTable.startsAt, now)), or(isNull(offersTable.endsAt), gte(offersTable.endsAt, now))))
      .orderBy(offersTable.id);
    res.json(rows.map((row) => ({
      ...row,
      productPrice: Number(row.productPrice),
      startsAt: row.startsAt?.toISOString() ?? null,
      endsAt: row.endsAt?.toISOString() ?? null,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    })));
  } catch (err) {
    req.log.error({ err }, "Failed to list active offers");
    res.status(500).json({ error: "Failed to list offers" });
  }
});

export default router;