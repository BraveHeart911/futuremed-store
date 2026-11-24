-- Smart Life commercial data -> existing 15 Draft products. Development only. Idempotent; single transaction.
-- Source: "Consumables Items (2).xlsx", worksheet "Worksheet" (owner-approved decisions: prices/barcodes = Smart Life,
-- Distance Gauge packs = variants, VAT = exact). Values below are the owner's exact row transcriptions.
-- Does not change status, names, categories, media, SKU, cost or stock. Requires smart-life-variants-development.sql.
BEGIN;

-- 1) Guard: the 15 expected products must exist with these exact names and remain Draft; otherwise abort.
DO $$
DECLARE expected jsonb := '{
 "34":"NOIR FitOver White Goggles – Hair Removal – 755/1064 nm",
 "35":"NOIR ShieldFit Goggles – Hair Removal – 755/1064 nm",
 "36":"NOIR FitOver Black Goggles – Hair Removal – 755/1064 nm",
 "37":"Window Holder – Gentle Pro",
 "38":"Candela Cryogen Coolant Canisters – 1000 gm",
 "39":"Candela Distance Gauge – 15 mm",
 "40":"Candela Distance Gauge – 20 mm",
 "41":"Candela Distance Gauge – 22 mm",
 "42":"Candela Distance Gauge – 24 mm",
 "43":"Candela Distance Gauge – 26 mm",
 "44":"Clarity II Cryogen Coolant Canisters – 780 gm",
 "45":"Dual DI Filter – Candela Pro Series",
 "46":"755/1064 nm Sapphire Windows – Candela Pro Series",
 "47":"Candela Handpiece Cover DCD – GentleMax, Lase & YAG Pro",
 "48":"iDCD Cryogen Coolant Canisters – 1000 gm"}';
 bad text;
BEGIN
  IF (SELECT count(*) FROM products) <> 15 THEN RAISE EXCEPTION 'STOP: expected 15 products, found %', (SELECT count(*) FROM products); END IF;
  SELECT string_agg(k, ',') INTO bad FROM jsonb_each_text(expected) e(k, v)
   WHERE NOT EXISTS (SELECT 1 FROM products p WHERE p.id = k::int AND p.name_en = v AND p.status = 'draft');
  IF bad IS NOT NULL THEN RAISE EXCEPTION 'STOP: product id/name/status mismatch for ids %', bad; END IF;
END $$;

-- 2) Confirmed single-pack products (product-level commercial fields).
CREATE TEMP TABLE sl_single(product_id int, source_row int, barcode text, source_name text, price numeric, vat numeric, pack_label text, pack_qty int) ON COMMIT DROP;
INSERT INTO sl_single VALUES
 (34,   5, '58735906', NULL, 750, 0,  NULL, NULL),
 (35,   4, '67360369', NULL, 750, 0,  NULL, NULL),
 (36,   6, '37713370', NULL, 750, 0,  NULL, NULL),
 (37,   9, '18483109', 'Window Holder - Gentle Pro ( Set of 5 )', 400, 0, 'Set of 5', 5),
 (38, 120, '102',      '(Box of 12) Candela - Cryogen Coolant Canisters - 1000 gm', 800, 15, 'Box of 12', 12),
 (44, 119, '101',      '(Box of 12) Clarity II - Cryogen Coolant Canisters - 780 gm', 900, 15, 'Box of 12', 12),
 (46,  53, '39869177', 'Candela Sapphire Windows -Box of 25', 750, 0, 'Box of 25', 25);

-- Refuse to overwrite any different pre-existing commercial value.
DO $$ DECLARE bad text; BEGIN
  SELECT string_agg(p.id::text, ',') INTO bad FROM products p JOIN sl_single s ON s.product_id = p.id
   WHERE (p.barcode IS NOT NULL AND p.barcode <> s.barcode) OR (p.price IS NOT NULL AND p.price <> s.price)
      OR (p.vat_rate IS NOT NULL AND p.vat_rate <> s.vat) OR (p.currency IS NOT NULL AND p.currency <> 'SAR');
  IF bad IS NOT NULL THEN RAISE EXCEPTION 'STOP: conflicting existing commercial values on ids %', bad; END IF;
END $$;

UPDATE products p SET barcode = s.barcode, price = s.price, currency = 'SAR', vat_rate = s.vat,
  sales_unit = 'حبة', pack_label = s.pack_label, pack_quantity = s.pack_qty, price_tax_inclusion = 'unspecified'
FROM sl_single s WHERE p.id = s.product_id;

-- 3) Distance Gauge pack variants (parents keep barcode/price NULL).
CREATE TEMP TABLE sl_variant(product_id int, source_row int, pack_label text, pack_qty int, barcode text, price numeric, sort int) ON COMMIT DROP;
INSERT INTO sl_variant VALUES
 (39,  8, 'Set of 5',  5, '69369067', 400, 1), (39, 21, 'Set of 10', 10, '96326658', 400, 2),
 (40, 14, 'Set of 5',  5, '95963843', 400, 1), (40, 27, 'Set of 10', 10, '18788445', 500, 2),
 (41, 15, 'Set of 5',  5, '88153365', 400, 1), (41, 26, 'Set of 10', 10, '91760173', 500, 2),
 (42, 13, 'Set of 5',  5, '47173403', 400, 1), (42, 25, 'Set of 10', 10, '20532852', 500, 2),
 (43,  7, 'Set of 5',  5, '14173446', 550, 1);

DO $$ DECLARE bad text; BEGIN
  SELECT string_agg(id::text, ',') INTO bad FROM products WHERE id BETWEEN 39 AND 43 AND (barcode IS NOT NULL OR price IS NOT NULL);
  IF bad IS NOT NULL THEN RAISE EXCEPTION 'STOP: Distance Gauge parent has a product-level barcode/price (ids %)', bad; END IF;
END $$;

INSERT INTO product_variants(product_id, pack_label, pack_quantity, barcode, price, currency, vat_rate, sales_unit, price_tax_inclusion, active, available_for_sale, sort_order)
SELECT product_id, pack_label, pack_qty, barcode, price, 'SAR', 0, 'حبة', 'unspecified', true, NULL, sort FROM sl_variant
ON CONFLICT (product_id, pack_label) DO UPDATE SET pack_quantity = EXCLUDED.pack_quantity, barcode = EXCLUDED.barcode,
  price = EXCLUDED.price, currency = EXCLUDED.currency, vat_rate = EXCLUDED.vat_rate, sales_unit = EXCLUDED.sales_unit,
  price_tax_inclusion = EXCLUDED.price_tax_inclusion, sort_order = EXCLUDED.sort_order;

-- 4) Auditable source mappings (Admin-only table).
CREATE TEMP TABLE sl_map(mapping_key text, product_id int, variant_id int, source_row int, source_barcode text, source_name text,
  source_price numeric, source_currency text, source_unit text, source_vat numeric, status text, note text) ON COMMIT DROP;

INSERT INTO sl_map
SELECT 'smartlife:consumables-items-2:row' || s.source_row || ':product' || s.product_id, s.product_id, NULL, s.source_row, s.barcode,
  COALESCE(s.source_name, p.name_en), s.price, 'SAR', 'حبة', s.vat, 'APPLIED',
  CASE WHEN s.source_name IS NULL THEN 'Source item name not transcribed by owner; catalog name shown.' END
FROM sl_single s JOIN products p ON p.id = s.product_id;
UPDATE sl_map SET note = 'Exact Candela listing; does NOT authorise these values for the separate iDCD Cryogen product (48).' WHERE product_id = 38;

INSERT INTO sl_map
SELECT 'smartlife:consumables-items-2:row' || v.source_row || ':variant:' || v.product_id || ':' || replace(lower(v.pack_label), ' ', '-'),
  v.product_id, pv.id, v.source_row, v.barcode, p.name_en || ' – ' || v.pack_label, v.price, 'SAR', 'حبة', 0, 'APPLIED',
  'Pack variant. Source item name not transcribed by owner; catalog name + pack shown.'
FROM sl_variant v JOIN product_variants pv ON pv.product_id = v.product_id AND pv.pack_label = v.pack_label JOIN products p ON p.id = v.product_id;

INSERT INTO sl_map VALUES
 ('smartlife:consumables-items-2:row117:candidate:product45', 45, NULL, 117, '07622795', 'Candela DI filter', 1500, 'SAR', 'حبة', 0, 'NEEDS_OWNER_CONFIRMATION',
  'Source name does not say "Dual" or "Pro Series". Not applied to product fields.'),
 ('smartlife:consumables-items-2:row44:candidate:product47', 47, NULL, 44, '91565822', 'Candela Hand Piece Cover 20/22/24 mm', 1000, 'SAR', 'حبة', 0, 'NEEDS_OWNER_CONFIRMATION',
  'Does not say DCD or confirm GentleMax/Lase/YAG Pro compatibility. Not applied.'),
 ('smartlife:consumables-items-2:row74:candidate:product47', 47, NULL, 74, '14382017', 'Candela Hand Piece Cover 12/15/18 mm + Trigger', 1300, 'SAR', 'حبة', 0, 'NEEDS_OWNER_CONFIRMATION',
  'Does not say DCD or confirm GentleMax/Lase/YAG Pro compatibility. Not applied.'),
 ('smartlife:consumables-items-2:row109:candidate:product47', 47, NULL, 109, '04843665', 'Candela Hand Piece Cover 12/15/18 mm', 1000, 'SAR', 'حبة', 0, 'NEEDS_OWNER_CONFIRMATION',
  'Does not say DCD or confirm GentleMax/Lase/YAG Pro compatibility. Not applied.'),
 ('smartlife:consumables-items-2:no-match:product48', 48, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, 'NO_MATCH_AWAITING_SOURCE_ITEM',
  'No exact iDCD entry in workbook. Candela Cryogen row 120 (barcode 102, 800 SAR, Box of 12, VAT 15%) must NOT be reused.'),
 ('smartlife:consumables-items-2:row12:excluded', NULL, NULL, 12, '35501533', 'Distance Gauge 18 mm – Set of 5', 400, 'SAR', 'حبة', 0, 'EXCLUDED',
  '18 mm is not part of the approved 15-product catalog. No product or variant created. Source item name not transcribed verbatim.'),
 ('smartlife:consumables-items-2:row36:excluded', NULL, NULL, 36, '94788209', 'Distance Gauge 18 mm – Set of 10', 500, 'SAR', 'حبة', 0, 'EXCLUDED',
  '18 mm is not part of the approved 15-product catalog. No product or variant created. Source item name not transcribed verbatim.'),
 ('smartlife:consumables-items-2:row85:excluded', NULL, NULL, 85, NULL, 'Spectra XT DI Filter', NULL, NULL, NULL, NULL, 'EXCLUDED',
  'Not a match for Dual DI Filter (45). Do not map. Commercial values not transcribed.');

INSERT INTO catalog_source_mappings(mapping_key, product_id, variant_id, source_system, source_file, source_sheet, source_row, source_barcode,
  source_name, source_price, source_currency, source_unit, source_vat_rate, mapping_status, note)
SELECT mapping_key, product_id, variant_id, 'smart-life', 'Consumables Items (2).xlsx', 'Worksheet', source_row, source_barcode,
  source_name, source_price, source_currency, source_unit, source_vat, status, note FROM sl_map
ON CONFLICT (mapping_key) DO UPDATE SET product_id = EXCLUDED.product_id, variant_id = EXCLUDED.variant_id, source_row = EXCLUDED.source_row,
  source_barcode = EXCLUDED.source_barcode, source_name = EXCLUDED.source_name, source_price = EXCLUDED.source_price,
  source_currency = EXCLUDED.source_currency, source_unit = EXCLUDED.source_unit, source_vat_rate = EXCLUDED.source_vat_rate,
  mapping_status = EXCLUDED.mapping_status, note = EXCLUDED.note;

-- 5) Post-conditions inside the transaction; any failure rolls everything back.
DO $$ BEGIN
  IF (SELECT count(*) FROM products WHERE status <> 'draft') > 0 THEN RAISE EXCEPTION 'STOP: non-draft product'; END IF;
  IF (SELECT count(*) FROM product_variants) <> 9 THEN RAISE EXCEPTION 'STOP: expected 9 variants'; END IF;
  IF EXISTS (SELECT 1 FROM products WHERE id IN (45,47,48) AND (barcode IS NOT NULL OR price IS NOT NULL OR vat_rate IS NOT NULL OR currency IS NOT NULL OR sales_unit IS NOT NULL))
    THEN RAISE EXCEPTION 'STOP: unconfirmed product received commercial values'; END IF;
  IF EXISTS (SELECT 1 FROM product_variants v JOIN products p ON p.barcode = v.barcode) THEN RAISE EXCEPTION 'STOP: barcode shared by product and variant'; END IF;
END $$;
COMMIT;
