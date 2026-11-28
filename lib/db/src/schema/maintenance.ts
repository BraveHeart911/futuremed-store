import { pgTable, serial, text, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
export const maintenanceRequestsTable = pgTable("maintenance_requests", {
  id: serial("id").primaryKey(),
  service: text("service").notNull(),
  name: text("name").notNull(),
  // Historical email retained, but never requested or returned by the maintenance flow.
  email: text("email"),
  manufacturer: text("manufacturer"),
  model: text("model"),
  phone: text("phone").notNull(),
  message: text("message"),
  status: text("status").notNull().default("new"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});
export const insertMaintenanceSchema = createInsertSchema(maintenanceRequestsTable);
export type MaintenanceRequest = typeof maintenanceRequestsTable.$inferSelect;
