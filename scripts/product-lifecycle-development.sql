-- Development-only, non-destructive transition. Do not run at startup or publish.
-- Existing rows get published before the default changes to draft.
BEGIN;
ALTER TABLE products ADD COLUMN IF NOT EXISTS status text NOT NULL DEFAULT 'published';
ALTER TABLE products ALTER COLUMN status SET DEFAULT 'draft';
ALTER TABLE products ADD COLUMN IF NOT EXISTS name_ar text;
ALTER TABLE products ADD COLUMN IF NOT EXISTS name_en text;
ALTER TABLE products ALTER COLUMN sku DROP NOT NULL;
ALTER TABLE products ALTER COLUMN price DROP NOT NULL;
ALTER TABLE products ALTER COLUMN category_id DROP NOT NULL;
ALTER TABLE products ALTER COLUMN in_stock DROP NOT NULL;
ALTER TABLE products ALTER COLUMN in_stock DROP DEFAULT;
ALTER TABLE products ALTER COLUMN stock_qty DROP NOT NULL;
ALTER TABLE products ALTER COLUMN stock_qty DROP DEFAULT;
COMMIT;
