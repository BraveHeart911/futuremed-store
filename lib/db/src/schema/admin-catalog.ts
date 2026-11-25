import { pgTable, serial, integer, text, numeric, timestamp, smallint, customType, check } from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { productsTable } from "./products";
import { productVariantsTable } from "./product-variants";

const bytea = customType<{ data: Buffer; driverData: Buffer }>({ dataType: () => "bytea" });

/**
 * Append-only record of every manual price change made by a Super Admin. Prices are VAT-exclusive.
 * Supplier import rows (catalog_source_mappings) are never edited; this table is the provenance trail.
 */
export const priceHistoryTable = pgTable("price_history", {
  id: serial("id").primaryKey(),
  productId: integer("product_id").notNull().references(() => productsTable.id, { onDelete: "cascade" }),
  variantId: integer("variant_id").references(() => productVariantsTable.id, { onDelete: "cascade" }),
  oldPrice: numeric("old_price", { precision: 10, scale: 2 }),
  newPrice: numeric("new_price", { precision: 10, scale: 2 }),
  currency: text("currency"),
  adminSlot: smallint("admin_slot"),
  provenance: text("provenance").$type<"manual_admin">().notNull().default("manual_admin"),
  note: text("note"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, t => [check("price_history_provenance", sql`${t.provenance} IN ('manual_admin')`)]);

/**
 * Admin-uploaded product files (images and self-contained GLB models), stored in the existing database so no
 * new paid storage service is needed. Files are served via /api/media-files/:id; draft files require an admin session.
 */
export const mediaFilesTable = pgTable("media_files", {
  id: serial("id").primaryKey(),
  sha256: text("sha256").notNull(),
  mime: text("mime").notNull(),
  kind: text("kind").$type<"image" | "model">().notNull(),
  size: integer("size").notNull(),
  originalName: text("original_name"),
  data: bytea("data").notNull(),
  adminSlot: smallint("admin_slot"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, t => [check("media_files_kind", sql`${t.kind} IN ('image','model')`)]);

export type PriceHistory = typeof priceHistoryTable.$inferSelect;
export type MediaFile = typeof mediaFilesTable.$inferSelect;
