import { pgTable, text, serial, integer, numeric, timestamp, jsonb } from "drizzle-orm/pg-core";
import { companiesTable, customerUsersTable } from "./commerce";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const ordersTable = pgTable("orders", {
  id: serial("id").primaryKey(),
  orderNumber: text("order_number").notNull().unique(),
  status: text("status").notNull().default("pending"),
  paymentStatus: text("payment_status").notNull().default("unpaid"),
  total: numeric("total", { precision: 10, scale: 2 }).notNull(),
  customerName: text("customer_name").notNull(),
  customerEmail: text("customer_email").notNull(),
  customerPhone: text("customer_phone").notNull(),
  shippingAddress: text("shipping_address").notNull(),
  notes: text("notes"),
  moyasarPaymentId: text("moyasar_payment_id"),
  sessionId: text("session_id"),
  // Immutable pricing snapshot at checkout; coupon edits never change history.
  subtotal: numeric("subtotal", { precision: 10, scale: 2 }),
  discountTotal: numeric("discount_total", { precision: 10, scale: 2 }),
  discountSnapshot: jsonb("discount_snapshot"),
  settledAt: timestamp("settled_at", { withTimezone: true }),
  refundedAmount: numeric("refunded_amount", { precision: 10, scale: 2 }),
  invoiceRequestedAt: timestamp("invoice_requested_at", { withTimezone: true }),
  // VAT computed from per-line snapshots. NULL on legacy orders created before tax snapshots existed.
  vatTotal: numeric("vat_total", { precision: 10, scale: 2 }),
  // Post-discount amount VAT is charged on (excludes included VAT). Shipping stays NULL while no rule is configured.
  taxableBase: numeric("taxable_base", { precision: 10, scale: 2 }),
  shippingTotal: numeric("shipping_total", { precision: 10, scale: 2 }),
  // Store credit applied by a verified customer (never for guests).
  walletApplied: numeric("wallet_applied", { precision: 10, scale: 2 }),
  // Set ONLY from a verified server-side customer identity, never from submitted email/phone. Guests stay NULL.
  companyId: integer("company_id").references(() => companiesTable.id),
  customerUserId: integer("customer_user_id").references(() => customerUsersTable.id),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const orderItemsTable = pgTable("order_items", {
  id: serial("id").primaryKey(),
  orderId: integer("order_id").notNull(),
  productId: integer("product_id").notNull(),
  productName: text("product_name").notNull(),
  productSku: text("product_sku").notNull(),
  price: numeric("price", { precision: 10, scale: 2 }).notNull(),
  quantity: integer("quantity").notNull(),
  subtotal: numeric("subtotal", { precision: 10, scale: 2 }).notNull(),
  // Immutable commercial snapshot of the purchased pack (NULL variant = parent-level product).
  variantId: integer("variant_id"),
  barcode: text("barcode"),
  packLabel: text("pack_label"),
  packQuantity: integer("pack_quantity"),
  currency: text("currency"),
  vatRate: numeric("vat_rate", { precision: 5, scale: 2 }),
  salesUnit: text("sales_unit"),
  priceTaxInclusion: text("price_tax_inclusion"),
  vatAmount: numeric("vat_amount", { precision: 10, scale: 2 }),
  discountAmount: numeric("discount_amount", { precision: 10, scale: 2 }),
  lineTotal: numeric("line_total", { precision: 10, scale: 2 }),
});

export const insertOrderSchema = createInsertSchema(ordersTable).omit({ id: true, createdAt: true });
export type InsertOrder = z.infer<typeof insertOrderSchema>;
export type Order = typeof ordersTable.$inferSelect;

export const insertOrderItemSchema = createInsertSchema(orderItemsTable).omit({ id: true });
export type InsertOrderItem = z.infer<typeof insertOrderItemSchema>;
export type OrderItem = typeof orderItemsTable.$inferSelect;
