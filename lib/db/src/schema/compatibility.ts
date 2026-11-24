import { pgTable, serial, text, integer, primaryKey } from "drizzle-orm/pg-core";
import { productsTable } from "./products";
import { createInsertSchema } from "drizzle-zod";
export const deviceManufacturersTable = pgTable("device_manufacturers", {
  id: serial("id").primaryKey(), nameAr: text("name_ar").notNull(), nameEn: text("name_en").notNull(),
});
export const deviceModelsTable = pgTable("device_models", {
  id: serial("id").primaryKey(),
  manufacturerId: integer("manufacturer_id").notNull().references(() => deviceManufacturersTable.id),
  nameAr: text("name_ar").notNull(), nameEn: text("name_en").notNull(),
});
export const productCompatibilityTable = pgTable("product_compatibility", {
  productId: integer("product_id").notNull().references(() => productsTable.id, { onDelete: "cascade" }),
  modelId: integer("model_id").notNull().references(() => deviceModelsTable.id),
  state: text("state").$type<"verified" | "owner-supplied-unverified" | "needs-review">().notNull().default("needs-review"),
  evidence: text("evidence"),
}, t => [primaryKey({ columns: [t.productId, t.modelId] })]);
export const insertCompatibilitySchema = createInsertSchema(productCompatibilityTable);
export type ProductCompatibility = typeof productCompatibilityTable.$inferSelect;
