import { pgTable, text, serial, integer, numeric, timestamp, unique } from "drizzle-orm/pg-core";
import { productVariantsTable } from "./product-variants";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const cartItemsTable = pgTable("cart_items", {
  id: serial("id").primaryKey(),
  sessionId: text("session_id").notNull(),
  productId: integer("product_id").notNull(),
  quantity: integer("quantity").notNull().default(1),
  price: numeric("price", { precision: 10, scale: 2 }).notNull(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
  // Line identity is (session, product, variant) so different packs of one product coexist.
  variantId: integer("variant_id").references(() => productVariantsTable.id, { onDelete: "cascade" }),
  // Informational snapshot; checkout always re-reads live price/tax server-side.
  barcode: text("barcode"),
  packLabel: text("pack_label"),
  packQuantity: integer("pack_quantity"),
  currency: text("currency"),
  vatRate: numeric("vat_rate", { precision: 5, scale: 2 }),
  salesUnit: text("sales_unit"),
  priceTaxInclusion: text("price_tax_inclusion"),
}, t => [unique("cart_items_line_identity").on(t.sessionId, t.productId, t.variantId).nullsNotDistinct()]);

export const insertCartItemSchema = createInsertSchema(cartItemsTable).omit({ id: true, createdAt: true, updatedAt: true });
export type InsertCartItem = z.infer<typeof insertCartItemSchema>;
export type CartItem = typeof cartItemsTable.$inferSelect;
