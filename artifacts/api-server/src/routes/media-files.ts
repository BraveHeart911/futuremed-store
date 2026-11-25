import { Router } from "express";
import { and, eq, or } from "drizzle-orm";
import { db, mediaFilesTable, productMediaTable, productsTable } from "@workspace/db";
import { lookupSession } from "../lib/admin-security";
import { mediaFileUrl } from "../lib/media-files";

const router = Router();

/**
 * Serves admin-uploaded product files. A file is public only while it belongs to published media of a published
 * product; every other file (draft media, draft/archived products, orphans) needs an admin session and is never cached.
 */
router.get("/media-files/:id", async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id < 1) { res.status(404).end(); return; }
  try {
    const url = mediaFileUrl(id);
    const [publicUse] = await db.select({ id: productMediaTable.id }).from(productMediaTable)
      .innerJoin(productsTable, eq(productsTable.id, productMediaTable.productId))
      .where(and(or(eq(productMediaTable.url, url), eq(productMediaTable.poster, url)),
        eq(productMediaTable.publication, "published"), eq(productsTable.status, "published"))).limit(1);
    if (!publicUse && !(await lookupSession(req))) { res.setHeader("Cache-Control", "no-store"); res.status(404).end(); return; }
    const [file] = await db.select().from(mediaFilesTable).where(eq(mediaFilesTable.id, id));
    if (!file) { res.status(404).end(); return; }
    res.setHeader("Content-Type", file.mime);
    res.setHeader("Content-Length", String(file.size));
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Content-Security-Policy", "default-src 'none'; sandbox");
    res.setHeader("Cross-Origin-Resource-Policy", "same-origin");
    res.setHeader("Cache-Control", publicUse ? "public, max-age=300" : "private, no-store");
    res.setHeader("ETag", `"${file.sha256}"`);
    if (req.get("if-none-match") === `"${file.sha256}"`) { res.status(304).end(); return; }
    res.end(file.data);
  } catch (error) {
    req.log.error({ error }, "Media file could not be served");
    res.status(500).end();
  }
});

export default router;
