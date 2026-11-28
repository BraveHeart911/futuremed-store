import { customType, integer, pgTable, serial, text, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { maintenanceRequestsTable } from "./maintenance";

const bytea = customType<{ data: Buffer; driverData: Buffer }>({ dataType: () => "bytea" });
export const maintenanceRequestPhotosTable = pgTable("maintenance_request_photos", {
  id: serial("id").primaryKey(),
  requestId: integer("request_id").notNull().references(() => maintenanceRequestsTable.id, { onDelete: "cascade" }),
  mime: text("mime").notNull(),
  size: integer("size").notNull(),
  data: bytea("data").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});
export const insertMaintenancePhotoSchema = createInsertSchema(maintenanceRequestPhotosTable).omit({ id: true, createdAt: true });
export type MaintenancePhoto = typeof maintenanceRequestPhotosTable.$inferSelect;
