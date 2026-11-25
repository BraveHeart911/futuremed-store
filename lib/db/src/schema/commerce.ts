import { sql } from "drizzle-orm";
import {
  boolean, check, integer, jsonb, numeric, pgTable, serial, text, timestamp, uniqueIndex,
} from "drizzle-orm/pg-core";
import { ordersTable } from "./orders";

/** Customer companies. Completely separate from the two Super Admin slots. */
export const companiesTable = pgTable("companies", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  // Normalised commercial registration / VAT identity, used to block duplicate referral identities.
  identityKey: text("identity_key").unique(),
  billingName: text("billing_name"),
  vatNumber: text("vat_number"),
  status: text("status").$type<"active" | "suspended">().notNull().default("active"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, t => [check("company_status", sql`${t.status} IN ('active','suspended')`)]);

export const companyAddressesTable = pgTable("company_addresses", {
  id: serial("id").primaryKey(),
  companyId: integer("company_id").notNull().references(() => companiesTable.id),
  label: text("label").notNull(),
  city: text("city"),
  addressLine: text("address_line").notNull(),
  isBilling: boolean("is_billing").notNull().default(false),
});

export const customerUsersTable = pgTable("customer_users", {
  id: serial("id").primaryKey(),
  companyId: integer("company_id").notNull().references(() => companiesTable.id),
  email: text("email").notNull().unique(),
  phone: text("phone"),
  verifiedAt: timestamp("verified_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

/** Guest orders are only attached through an explicit verified claim, never by email/phone match. */
export const orderClaimsTable = pgTable("order_claims", {
  orderId: integer("order_id").primaryKey().references(() => ordersTable.id),
  companyId: integer("company_id").notNull().references(() => companiesTable.id),
  method: text("method").notNull(),
  claimedAt: timestamp("claimed_at", { withTimezone: true }).notNull().defaultNow(),
});

export const referralSettingsTable = pgTable("referral_settings", {
  id: integer("id").primaryKey().default(1),
  rewardSar: numeric("reward_sar", { precision: 10, scale: 2 }).notNull().default("500"),
  thresholdSar: numeric("threshold_sar", { precision: 12, scale: 2 }).notNull().default("10000"),
  enabled: boolean("enabled").notNull().default(false),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, t => [check("referral_settings_singleton", sql`${t.id} = 1`)]);

export const referralCodesTable = pgTable("referral_codes", {
  code: text("code").primaryKey(),
  companyId: integer("company_id").notNull().unique().references(() => companiesTable.id),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

/** One attribution per referred company; reward issued at most once (unique ledger key). */
export const referralsTable = pgTable("referrals", {
  id: serial("id").primaryKey(),
  referrerCompanyId: integer("referrer_company_id").notNull().references(() => companiesTable.id),
  referredCompanyId: integer("referred_company_id").notNull().unique().references(() => companiesTable.id),
  code: text("code").notNull(),
  status: text("status").$type<"pending" | "rewarded" | "reversed">().notNull().default("pending"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, t => [check("no_self_referral", sql`${t.referrerCompanyId} <> ${t.referredCompanyId}`)]);

/** Append-only store-credit ledger. Balance = SUM(amount). No cash withdrawal type exists. */
export const walletLedgerTable = pgTable("wallet_ledger", {
  id: serial("id").primaryKey(),
  companyId: integer("company_id").notNull().references(() => companiesTable.id),
  kind: text("kind").$type<"referral_credit" | "redemption" | "reversal" | "adjustment">().notNull(),
  amount: numeric("amount", { precision: 12, scale: 2 }).notNull(),
  orderId: integer("order_id"),
  referralId: integer("referral_id"),
  idempotencyKey: text("idempotency_key").notNull().unique(),
  note: text("note"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, t => [check("wallet_kind", sql`${t.kind} IN ('referral_credit','redemption','reversal','adjustment')`)]);

export const couponsTable = pgTable("coupons", {
  id: serial("id").primaryKey(),
  code: text("code").notNull().unique(),
  campaignName: text("campaign_name").notNull(),
  season: text("season"),
  kind: text("kind").$type<"percent" | "fixed">().notNull(),
  value: numeric("value", { precision: 10, scale: 2 }).notNull(),
  productIds: integer("product_ids").array(),
  categoryIds: integer("category_ids").array(),
  minOrderSar: numeric("min_order_sar", { precision: 12, scale: 2 }),
  startsAt: timestamp("starts_at", { withTimezone: true }),
  endsAt: timestamp("ends_at", { withTimezone: true }),
  usageLimit: integer("usage_limit"),
  perCompanyLimit: integer("per_company_limit"),
  stackable: boolean("stackable").notNull().default(false),
  active: boolean("active").notNull().default(false),
  bannerAr: text("banner_ar"),
  bannerEn: text("banner_en"),
  // Archived coupons are never redeemable and are hidden from active management; history keeps referencing them.
  archivedAt: timestamp("archived_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, t => [
  check("coupon_kind", sql`${t.kind} IN ('percent','fixed')`),
  check("coupon_value", sql`${t.value} > 0 AND (${t.kind} <> 'percent' OR ${t.value} <= 100)`),
]);

export const couponRedemptionsTable = pgTable("coupon_redemptions", {
  id: serial("id").primaryKey(),
  couponId: integer("coupon_id").notNull().references(() => couponsTable.id),
  orderId: integer("order_id").notNull().references(() => ordersTable.id),
  companyId: integer("company_id"),
  discountSar: numeric("discount_sar", { precision: 12, scale: 2 }).notNull(),
  snapshot: jsonb("snapshot").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, t => [uniqueIndex("coupon_redemption_once_per_order").on(t.couponId, t.orderId)]);

/** Marketing analytics only. No IP, user agent string, names, emails, phones or raw search text. */
export const analyticsEventsTable = pgTable("analytics_events", {
  id: serial("id").primaryKey(),
  visitorId: text("visitor_id").notNull(),
  sessionId: text("session_id").notNull(),
  authenticated: boolean("authenticated").notNull().default(false),
  name: text("name").notNull(),
  path: text("path"),
  productId: integer("product_id"),
  categoryId: integer("category_id"),
  deviceCategory: text("device_category"),
  utmSource: text("utm_source"),
  utmMedium: text("utm_medium"),
  utmCampaign: text("utm_campaign"),
  referrerHost: text("referrer_host"),
  searchLength: integer("search_length"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const analyticsSettingsTable = pgTable("analytics_settings", {
  id: integer("id").primaryKey().default(1),
  retentionDays: integer("retention_days").notNull().default(180),
}, t => [check("analytics_settings_singleton", sql`${t.id} = 1`), check("retention_range", sql`${t.retentionDays} BETWEEN 7 AND 730`)]);

export const erpSettingsTable = pgTable("erp_settings", {
  id: integer("id").primaryKey().default(1),
  provider: text("provider").notNull().default("smartlife"),
  ownership: jsonb("ownership").notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, t => [check("erp_settings_singleton", sql`${t.id} = 1`)]);

export const erpSyncJobsTable = pgTable("erp_sync_jobs", {
  id: serial("id").primaryKey(),
  provider: text("provider").notNull(),
  entity: text("entity").notNull(),
  externalId: text("external_id").notNull(),
  idempotencyKey: text("idempotency_key").notNull().unique(),
  status: text("status").$type<"dry_run" | "queued" | "done" | "pending" | "previewed" | "blocked" | "failed" | "retryable" | "reconciled">().notNull(),
  attempts: integer("attempts").notNull().default(0),
  lastError: text("last_error"),
  orderId: integer("order_id"),
  revision: integer("revision").notNull().default(0),
  payload: jsonb("payload"),
  maxAttempts: integer("max_attempts").notNull().default(5),
  nextAttemptAt: timestamp("next_attempt_at", { withTimezone: true }),
  ack: jsonb("ack"),
  reconciledAt: timestamp("reconciled_at", { withTimezone: true }),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, t => [check("erp_sync_jobs_status_check", sql`${t.status} IN ('dry_run','queued','done','pending','previewed','blocked','failed','retryable','reconciled')`)]);

/** Admin-managed warranty text. Only rows an Admin marks approved are public; no terms are invented. */
export const warrantyEntriesTable = pgTable("warranty_entries", {
  id: serial("id").primaryKey(),
  brand: text("brand").notNull(),
  scope: text("scope").notNull(),
  termsAr: text("terms_ar").notNull(),
  termsEn: text("terms_en").notNull(),
  approved: boolean("approved").notNull().default(false),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});
