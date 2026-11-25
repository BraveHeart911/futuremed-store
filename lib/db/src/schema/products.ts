import { pgTable, text, serial, integer, boolean, numeric, timestamp, check } from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const productsTable = pgTable("products", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  nameAr: text("name_ar"),
  nameEn: text("name_en"),
  status: text("status").$type<"draft" | "published" | "archived">().notNull().default("draft"),
  sku: text("sku").unique(),
  barcode: text("barcode").unique(),
  currency: text("currency"),
  cost: numeric("cost", { precision: 10, scale: 2 }),
  vatRate: numeric("vat_rate", { precision: 5, scale: 2 }),
  partNumber: text("part_number"),
  productManufacturer: text("product_manufacturer"),
  identityReview: text("identity_review"),
  description: text("description"),
  price: numeric("price", { precision: 10, scale: 2 }),
  compareAtPrice: numeric("compare_at_price", { precision: 10, scale: 2 }),
  categoryId: integer("category_id"),
  imageUrl: text("image_url"),
  inStock: boolean("in_stock"),
  stockQty: integer("stock_qty"),
  featured: boolean("featured").notNull().default(false),
  tags: text("tags"),
  // Source-supplied sales unit / pack (e.g. "حبة", "Set of 5"). NULL when unknown.
  salesUnit: text("sales_unit"),
  packLabel: text("pack_label"),
  packQuantity: integer("pack_quantity"),
  // Whether `price` includes VAT. The supplier list does not say, so it stays 'unspecified' until confirmed.
  priceTaxInclusion: text("price_tax_inclusion").$type<"unspecified" | "inclusive" | "exclusive">().notNull().default("unspecified"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
}, t => [check("products_price_tax_inclusion", sql`${t.priceTaxInclusion} IN ('unspecified','inclusive','exclusive')`)]);

export const insertProductSchema = createInsertSchema(productsTable).omit({ id: true, createdAt: true });
export type InsertProduct = z.infer<typeof insertProductSchema>;
export type Product = typeof productsTable.$inferSelect;
