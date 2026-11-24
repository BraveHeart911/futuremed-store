-- Additive, idempotent schema for variant-aware cart/order lines, tax snapshots, coupon archive,
-- and verified-identity order references. Development only. Names match the Drizzle schema.
BEGIN;
-- Cart lines: identity is (session, product, variant). Price/tax are re-read server-side; snapshots are informational.
ALTER TABLE cart_items ADD COLUMN IF NOT EXISTS variant_id integer;
ALTER TABLE cart_items ADD COLUMN IF NOT EXISTS barcode text;
ALTER TABLE cart_items ADD COLUMN IF NOT EXISTS pack_label text;
ALTER TABLE cart_items ADD COLUMN IF NOT EXISTS pack_quantity integer;
ALTER TABLE cart_items ADD COLUMN IF NOT EXISTS currency text;
ALTER TABLE cart_items ADD COLUMN IF NOT EXISTS vat_rate numeric(5,2);
ALTER TABLE cart_items ADD COLUMN IF NOT EXISTS sales_unit text;
ALTER TABLE cart_items ADD COLUMN IF NOT EXISTS price_tax_inclusion text;
DO $$ BEGIN
  ALTER TABLE cart_items ADD CONSTRAINT cart_items_variant_id_product_variants_id_fk FOREIGN KEY (variant_id) REFERENCES product_variants(id) ON DELETE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE cart_items ADD CONSTRAINT cart_items_line_identity UNIQUE NULLS NOT DISTINCT (session_id, product_id, variant_id);
EXCEPTION WHEN duplicate_object OR duplicate_table THEN NULL; END $$;

-- Order lines: immutable commercial snapshot.
ALTER TABLE order_items ADD COLUMN IF NOT EXISTS variant_id integer;
ALTER TABLE order_items ADD COLUMN IF NOT EXISTS barcode text;
ALTER TABLE order_items ADD COLUMN IF NOT EXISTS pack_label text;
ALTER TABLE order_items ADD COLUMN IF NOT EXISTS pack_quantity integer;
ALTER TABLE order_items ADD COLUMN IF NOT EXISTS currency text;
ALTER TABLE order_items ADD COLUMN IF NOT EXISTS vat_rate numeric(5,2);
ALTER TABLE order_items ADD COLUMN IF NOT EXISTS sales_unit text;
ALTER TABLE order_items ADD COLUMN IF NOT EXISTS price_tax_inclusion text;
ALTER TABLE order_items ADD COLUMN IF NOT EXISTS vat_amount numeric(10,2);

-- Orders: tax totals and verified identity references (only ever set from a verified server-side identity).
ALTER TABLE orders ADD COLUMN IF NOT EXISTS vat_total numeric(10,2);
ALTER TABLE orders ADD COLUMN IF NOT EXISTS company_id integer;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS customer_user_id integer;
DO $$ BEGIN
  ALTER TABLE orders ADD CONSTRAINT orders_company_id_companies_id_fk FOREIGN KEY (company_id) REFERENCES companies(id);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE orders ADD CONSTRAINT orders_customer_user_id_customer_users_id_fk FOREIGN KEY (customer_user_id) REFERENCES customer_users(id);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- Coupons: archive instead of hard delete so historical redemptions keep their reference.
ALTER TABLE coupons ADD COLUMN IF NOT EXISTS archived_at timestamptz;
COMMIT;
