-- Additive, idempotent schema for Smart Life source mapping + pack variants. Development only.
-- Names match the Drizzle schema so `drizzle-kit push` sees no drift.
BEGIN;
ALTER TABLE products ADD COLUMN IF NOT EXISTS sales_unit text;
ALTER TABLE products ADD COLUMN IF NOT EXISTS pack_label text;
ALTER TABLE products ADD COLUMN IF NOT EXISTS pack_quantity integer;
ALTER TABLE products ADD COLUMN IF NOT EXISTS price_tax_inclusion text NOT NULL DEFAULT 'unspecified';
DO $$ BEGIN
  ALTER TABLE products ADD CONSTRAINT products_price_tax_inclusion CHECK (price_tax_inclusion IN ('unspecified','inclusive','exclusive'));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE TABLE IF NOT EXISTS product_variants (
  id serial PRIMARY KEY,
  product_id integer NOT NULL,
  pack_label text NOT NULL,
  pack_quantity integer,
  barcode text,
  price numeric(10,2),
  currency text,
  vat_rate numeric(5,2),
  sales_unit text,
  price_tax_inclusion text NOT NULL DEFAULT 'unspecified',
  active boolean NOT NULL DEFAULT true,
  available_for_sale boolean,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT product_variants_product_id_products_id_fk FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE,
  CONSTRAINT product_variants_barcode_unique UNIQUE (barcode),
  CONSTRAINT product_variants_product_pack UNIQUE (product_id, pack_label),
  CONSTRAINT product_variants_price_tax_inclusion CHECK (price_tax_inclusion IN ('unspecified','inclusive','exclusive'))
);

CREATE TABLE IF NOT EXISTS catalog_source_mappings (
  id serial PRIMARY KEY,
  mapping_key text NOT NULL,
  product_id integer,
  variant_id integer,
  source_system text NOT NULL,
  source_file text NOT NULL,
  source_sheet text,
  source_row integer,
  source_barcode text,
  source_name text,
  source_price numeric(10,2),
  source_currency text,
  source_unit text,
  source_vat_rate numeric(5,2),
  mapping_status text NOT NULL,
  note text,
  imported_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT catalog_source_mappings_mapping_key_unique UNIQUE (mapping_key),
  CONSTRAINT catalog_source_mappings_product_id_products_id_fk FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE,
  CONSTRAINT catalog_source_mappings_variant_id_product_variants_id_fk FOREIGN KEY (variant_id) REFERENCES product_variants(id) ON DELETE CASCADE,
  CONSTRAINT catalog_source_mappings_status CHECK (mapping_status IN ('APPLIED','NEEDS_OWNER_CONFIRMATION','NO_MATCH_AWAITING_SOURCE_ITEM','EXCLUDED'))
);
COMMIT;
