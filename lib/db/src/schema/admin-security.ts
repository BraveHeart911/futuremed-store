import { pgTable, smallint, text, timestamp, boolean, serial, check } from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { createInsertSchema } from "drizzle-zod";

// A two-slot primary key makes a third administrator impossible.
export const superAdminsTable = pgTable("super_admins", {
  slot: smallint("slot").primaryKey(),
  email: text("email").notNull().unique(),
  passwordHash: text("password_hash").notNull(),
  active: boolean("active").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, t => [check("super_admin_two_slots", sql`${t.slot} IN (1, 2)`)]);
export const adminSessionsTable = pgTable("admin_sessions", {
  tokenHash: text("token_hash").primaryKey(),
  adminSlot: smallint("admin_slot").notNull().references(() => superAdminsTable.slot),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  lastSeenAt: timestamp("last_seen_at", { withTimezone: true }).notNull().defaultNow(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
});
// Only insert/select are exposed by application services; never update/delete.
export const securityAuditTable = pgTable("security_audit", {
  id: serial("id").primaryKey(),
  adminSlot: smallint("admin_slot"),
  action: text("action").notNull(),
  resource: text("resource").notNull(),
  outcome: text("outcome").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});
export const insertSuperAdminSchema = createInsertSchema(superAdminsTable);
export type SuperAdmin = typeof superAdminsTable.$inferSelect;
