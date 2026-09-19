import { boolean, integer, pgTable, serial, text, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const adminTasksTable = pgTable("admin_tasks", {
  id: serial("id").primaryKey(),
  category: text("category").notNull(),
  title: text("title").notNull(),
  completed: boolean("completed").notNull().default(false),
  orderId: integer("order_id"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
});

export const insertAdminTaskSchema = createInsertSchema(adminTasksTable).omit({ id: true, createdAt: true, updatedAt: true });
export type InsertAdminTask = z.infer<typeof insertAdminTaskSchema>;
export type AdminTask = typeof adminTasksTable.$inferSelect;