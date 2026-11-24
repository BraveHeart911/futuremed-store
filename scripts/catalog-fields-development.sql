-- Additive development preparation only. Does not replace catalog data.
BEGIN;
ALTER TABLE products ADD COLUMN IF NOT EXISTS barcode text UNIQUE;
ALTER TABLE products ADD COLUMN IF NOT EXISTS currency text;
ALTER TABLE products ADD COLUMN IF NOT EXISTS cost numeric(10,2);
ALTER TABLE products ADD COLUMN IF NOT EXISTS vat_rate numeric(5,2);
ALTER TABLE products ADD COLUMN IF NOT EXISTS part_number text;
ALTER TABLE products ADD COLUMN IF NOT EXISTS product_manufacturer text;
ALTER TABLE products ADD COLUMN IF NOT EXISTS identity_review text;
CREATE TABLE IF NOT EXISTS device_manufacturers (
 id serial PRIMARY KEY, name_ar text NOT NULL, name_en text NOT NULL
);
CREATE TABLE IF NOT EXISTS device_models (
 id serial PRIMARY KEY, manufacturer_id integer NOT NULL REFERENCES device_manufacturers(id),
 name_ar text NOT NULL, name_en text NOT NULL
);
CREATE TABLE IF NOT EXISTS product_compatibility (
 product_id integer NOT NULL REFERENCES products(id) ON DELETE CASCADE,
 model_id integer NOT NULL REFERENCES device_models(id),
 state text NOT NULL DEFAULT 'needs-review' CHECK(state IN ('verified','owner-supplied-unverified','needs-review')),
 evidence text, PRIMARY KEY(product_id,model_id)
);
COMMIT;
