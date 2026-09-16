import { createInsertSchema } from "drizzle-zod";
import { boolean, integer, pgEnum, pgTable, serial, text, timestamp } from "drizzle-orm/pg-core";
import { z } from "zod/v4";
import { productsTable } from "./products";

export const productMediaTypeEnum = pgEnum("product_media_type", ["image", "360", "model"]);
export const productMediaPublicationEnum = pgEnum("product_media_publication", ["draft", "published"]);

export const productMediaTable = pgTable("product_media", {
  id: serial("id").primaryKey(),
  productId: integer("product_id")
    .notNull()
    .references(() => productsTable.id, { onDelete: "cascade" }),
  type: productMediaTypeEnum("type").notNull().default("image"),
  url: text("url").notNull(),
  order: integer("order").notNull().default(0),
  primary: boolean("primary").notNull().default(false),
  alt: text("alt"),
  poster: text("poster"),
  publication: productMediaPublicationEnum("publication").notNull().default("published"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const insertProductMediaSchema = createInsertSchema(productMediaTable).omit({
  id: true,
  createdAt: true,
});
export type InsertProductMedia = z.infer<typeof insertProductMediaSchema>;
export type ProductMedia = typeof productMediaTable.$inferSelect;