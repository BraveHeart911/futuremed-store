import { pgTable, text, serial, integer, boolean, numeric, timestamp, unique, check } from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { productsTable } from "./products";

// Sellable pack variants of one parent product (e.g. Distance Gauge 15 mm: Set of 5 / Set of 10).
// Commercial values live here, never duplicated on the parent product.
export const productVariantsTable = pgTable("product_variants", {
  id: serial("id").primaryKey(),
  productId: integer("product_id").notNull().references(() => productsTable.id, { onDelete: "cascade" }),
  packLabel: text("pack_label").notNull(),
  packQuantity: integer("pack_quantity"),
  barcode: text("barcode").unique(),
  price: numeric("price", { precision: 10, scale: 2 }),
  currency: text("currency"),
  vatRate: numeric("vat_rate", { precision: 5, scale: 2 }),
  salesUnit: text("sales_unit"),
  priceTaxInclusion: text("price_tax_inclusion").$type<"unspecified" | "inclusive" | "exclusive">().notNull().default("unspecified"),
  // Whether this variant is a live option of its product (record-level).
  active: boolean("active").notNull().default(true),
  // Commercial availability; NULL = unknown (not supplied by the source).
  availableForSale: boolean("available_for_sale"),
  sortOrder: integer("sort_order").notNull().default(0),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, t => [
  unique("product_variants_product_pack").on(t.productId, t.packLabel),
  check("product_variants_price_tax_inclusion", sql`${t.priceTaxInclusion} IN ('unspecified','inclusive','exclusive')`),
]);

// Admin-only audit of how supplier/ERP source rows map to catalog records, including
// unconfirmed candidates, no-match decisions and excluded source rows. Never exposed publicly.
export const catalogSourceMappingsTable = pgTable("catalog_source_mappings", {
  id: serial("id").primaryKey(),
  mappingKey: text("mapping_key").notNull().unique(),
  productId: integer("product_id").references(() => productsTable.id, { onDelete: "cascade" }),
  variantId: integer("variant_id").references(() => productVariantsTable.id, { onDelete: "cascade" }),
  sourceSystem: text("source_system").notNull(),
  sourceFile: text("source_file").notNull(),
  sourceSheet: text("source_sheet"),
  sourceRow: integer("source_row"),
  sourceBarcode: text("source_barcode"),
  sourceName: text("source_name"),
  sourcePrice: numeric("source_price", { precision: 10, scale: 2 }),
  sourceCurrency: text("source_currency"),
  sourceUnit: text("source_unit"),
  sourceVatRate: numeric("source_vat_rate", { precision: 5, scale: 2 }),
  mappingStatus: text("mapping_status").$type<"APPLIED" | "NEEDS_OWNER_CONFIRMATION" | "NO_MATCH_AWAITING_SOURCE_ITEM" | "EXCLUDED">().notNull(),
  note: text("note"),
  importedAt: timestamp("imported_at", { withTimezone: true }).notNull().defaultNow(),
}, t => [
  check("catalog_source_mappings_status", sql`${t.mappingStatus} IN ('APPLIED','NEEDS_OWNER_CONFIRMATION','NO_MATCH_AWAITING_SOURCE_ITEM','EXCLUDED')`),
]);

export type ProductVariant = typeof productVariantsTable.$inferSelect;
export type CatalogSourceMapping = typeof catalogSourceMappingsTable.$inferSelect;
