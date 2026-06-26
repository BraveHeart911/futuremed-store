import { Router } from "express";
import { db, quotesTable } from "@workspace/db";
import { CreateQuoteBody } from "@workspace/api-zod";

const router = Router();

router.post("/quotes", async (req, res): Promise<void> => {
  try {
    const body = CreateQuoteBody.safeParse(req.body);
    if (!body.success) {
      res.status(400).json({ error: "Invalid quote data" });
      return;
    }

    const [quote] = await db.insert(quotesTable).values({
      name: body.data.name,
      email: body.data.email,
      phone: body.data.phone,
      company: body.data.company ?? null,
      message: body.data.message,
      productIds: body.data.productIds ?? null,
      status: "new",
    }).returning();

    res.status(201).json({
      ...quote,
      createdAt: quote.createdAt.toISOString(),
    });
  } catch (err) {
    req.log.error({ err }, "Failed to create quote");
    res.status(500).json({ error: "Failed to create quote" });
  }
});

export default router;
