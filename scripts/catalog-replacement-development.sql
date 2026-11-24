-- Development-only, one-time catalog replacement. NOT a startup/deploy hook.
-- Recovery point: db-backups/futuremed-dev-20261125-004230+0300.dump
-- (SHA-256 40747eb81e1e69692046160e0db1347fbf403f2dee069729bc2e73c68da1e3e4).
-- Unknown commercial/technical fields are intentionally left NULL.
\set ON_ERROR_STOP on
BEGIN;
LOCK TABLE products, product_media, categories, cart_items, offers, order_items, orders, quotes, product_compatibility IN ACCESS EXCLUSIVE MODE;

-- Abort on any historical/financial reference. History must never be rewritten.
DO $$
DECLARE n int;
BEGIN
  SELECT count(*) INTO n FROM order_items;            IF n > 0 THEN RAISE EXCEPTION 'order_items exist (%): stop', n; END IF;
  SELECT count(*) INTO n FROM orders;                 IF n > 0 THEN RAISE EXCEPTION 'orders exist (%): stop', n; END IF;
  SELECT count(*) INTO n FROM quotes WHERE coalesce(product_ids,'') <> ''; IF n > 0 THEN RAISE EXCEPTION 'quotes reference products (%): stop', n; END IF;
  SELECT count(*) INTO n FROM products;               IF n <> 19 THEN RAISE EXCEPTION 'expected 19 products, found %', n; END IF;
  SELECT count(*) INTO n FROM products WHERE status='published'; IF n <> 12 THEN RAISE EXCEPTION 'expected 12 published, found %', n; END IF;
END $$;

-- Remove only catalog-dependent, non-historical rows.
DELETE FROM cart_items;          -- 1 orphan row (product 32 already missing) + any references to old catalog
DELETE FROM offers;              -- product-linked promotional rows (0 at audit)
DELETE FROM product_compatibility;
DELETE FROM products;            -- product_media cascades
DELETE FROM categories;

ALTER TABLE categories ADD COLUMN IF NOT EXISTS name_ar text;

INSERT INTO categories(name,name_ar,slug,icon) VALUES
 ('Laser Safety Eyewear','نظارات الحماية من الليزر','laser-safety-eyewear','shield'),
 ('Cryogen & Cooling Consumables','مستهلكات غاز التبريد Cryogen','cryogen-cooling','snowflake'),
 ('Distance Gauges','مقاييس المسافة','distance-gauges','ruler'),
 ('Handpiece Accessories','ملحقات القبضات','handpiece-accessories','tool'),
 ('Laser Optical Consumables','المستهلكات البصرية لأجهزة الليزر','laser-optical','aperture'),
 ('Water Filtration & DI Components','مكونات فلترة المياه وDI','water-filtration-di','filter');

CREATE TEMP TABLE new_catalog(k text, name_en text, name_ar text, cat text, folder text, legacy_png text, review text) ON COMMIT DROP;
INSERT INTO new_catalog VALUES
 ('noir-white','NOIR FitOver White Goggles – Hair Removal – 755/1064 nm','نظارات NOIR FitOver البيضاء – لإزالة الشعر – 755/1064 نانومتر','laser-safety-eyewear','noir-fitover-white',NULL,NULL),
 ('noir-shieldfit','NOIR ShieldFit Goggles – Hair Removal – 755/1064 nm','نظارات NOIR ShieldFit – لإزالة الشعر – 755/1064 نانومتر','laser-safety-eyewear','noir-shieldfit',NULL,NULL),
 ('noir-black','NOIR FitOver Black Goggles – Hair Removal – 755/1064 nm','نظارات NOIR FitOver السوداء – لإزالة الشعر – 755/1064 نانومتر','laser-safety-eyewear','noir-fitover-black',NULL,NULL),
 ('window-holder','Window Holder – Gentle Pro','حامل النافذة – Gentle Pro','handpiece-accessories','window-holder-gentle-pro',NULL,NULL),
 ('candela-cryogen','Candela Cryogen Coolant Canisters – 1000 gm','عبوات غاز التبريد Cryogen من Candela – 1000 غرام','cryogen-cooling','candela-cryogen-1000gm',NULL,
   'Identity and part number unverified. Kept separate from iDCD Cryogen 1000 gm until owner confirms whether they are the same product.'),
 ('gauge-15','Candela Distance Gauge – 15 mm','مقياس المسافة Candela – 15 مم','distance-gauges','candela-distance-gauge-15mm',NULL,NULL),
 ('gauge-20','Candela Distance Gauge – 20 mm','مقياس المسافة Candela – 20 مم','distance-gauges','candela-distance-gauge-20mm',NULL,NULL),
 ('gauge-22','Candela Distance Gauge – 22 mm','مقياس المسافة Candela – 22 مم','distance-gauges','candela-distance-gauge-22mm',NULL,NULL),
 ('gauge-24','Candela Distance Gauge – 24 mm','مقياس المسافة Candela – 24 مم','distance-gauges','candela-distance-gauge-24mm',NULL,NULL),
 ('gauge-26','Candela Distance Gauge – 26 mm','مقياس المسافة Candela – 26 مم','distance-gauges','candela-distance-gauge-26mm',NULL,NULL),
 ('clarity-cryogen','Clarity II Cryogen Coolant Canisters – 780 gm','عبوات غاز التبريد Cryogen لجهاز Clarity II – 780 غرام','cryogen-cooling','clarity-ii-cryogen-780gm',NULL,NULL),
 ('dual-di','Dual DI Filter – Candela Pro Series','فلتر DI مزدوج – سلسلة Candela Pro','water-filtration-di',NULL,'/product-images/batch-1/01-dual-di-filter-candela-pro-series.png',NULL),
 ('sapphire','755/1064 nm Sapphire Windows – Candela Pro Series','نوافذ سافاير 755/1064 نانومتر – سلسلة Candela Pro','laser-optical',NULL,'/product-images/batch-1/02-sapphire-windows-755-1064nm-candela-pro-series.png',NULL),
 ('hp-cover','Candela Handpiece Cover DCD – GentleMax, Lase & YAG Pro','غطاء قبضة Candela بنظام DCD – GentleMax وLase وYAG Pro','handpiece-accessories',NULL,'/product-images/batch-1/06-candela-handpiece-cover-dcd.png',NULL),
 ('idcd-cryogen','iDCD Cryogen Coolant Canisters – 1000 gm','عبوات غاز التبريد iDCD Cryogen – 1000 غرام','cryogen-cooling',NULL,'/product-images/batch-1/04-idcd-cryogen-coolant-canister-1000gm.png',
   'Identity and part number unverified. Kept separate from Candela Cryogen 1000 gm until owner confirms whether they are the same product.');

CREATE TEMP TABLE inserted(k text, id int) ON COMMIT DROP;
WITH ins AS (
  INSERT INTO products(name,name_en,name_ar,category_id,status,featured,identity_review)
  SELECT n.name_en,n.name_en,n.name_ar,c.id,'draft',false,n.review
  FROM new_catalog n JOIN categories c ON c.slug=n.cat ORDER BY n.ctid
  RETURNING id,name_en)
INSERT INTO inserted SELECT n.k, ins.id FROM ins JOIN new_catalog n ON n.name_en=ins.name_en;

-- Legacy verified PNGs (one primary each).
INSERT INTO product_media(product_id,type,url,"order","primary",alt,publication)
SELECT i.id,'image',n.legacy_png,0,true,n.name_en,'published'
FROM new_catalog n JOIN inserted i USING(k) WHERE n.legacy_png IS NOT NULL;

-- Manifest-ordered WebP galleries (sequence 1 = primary).
CREATE TEMP TABLE manifest(product_group text, folder_slug text, sequence int, role text, output_file text,
  source_file text, width_px int, height_px int, source_bytes bigint, optimized_bytes bigint, mapping_note text) ON COMMIT DROP;
\copy manifest FROM 'artifacts/fmc-store/public/product-images/rebuild/manifest.csv' WITH (FORMAT csv, HEADER true, ENCODING 'UTF8')
DO $$ DECLARE n int; BEGIN
  SELECT count(*) INTO n FROM manifest; IF n <> 65 THEN RAISE EXCEPTION 'manifest rows %', n; END IF;
  SELECT count(DISTINCT folder_slug) INTO n FROM manifest; IF n <> 11 THEN RAISE EXCEPTION 'manifest groups %', n; END IF;
  SELECT count(*) INTO n FROM manifest m LEFT JOIN new_catalog c ON c.folder=m.folder_slug WHERE c.k IS NULL;
  IF n <> 0 THEN RAISE EXCEPTION 'unmapped manifest rows %', n; END IF;
END $$;
INSERT INTO product_media(product_id,type,url,"order","primary",alt,publication)
SELECT i.id,'image','/product-images/rebuild/'||m.output_file,m.sequence-1,m.role='primary',n.name_en,'published'
FROM manifest m JOIN new_catalog n ON n.folder=m.folder_slug JOIN inserted i USING(k);

-- Name-derived compatibility references: Admin review only, never public.
INSERT INTO device_manufacturers(name_en,name_ar) VALUES ('Candela','Candela'),('Lutronic','Lutronic');
INSERT INTO device_models(manufacturer_id,name_en,name_ar)
SELECT d.id,v.m,v.m FROM (VALUES ('Candela','Pro Series'),('Candela','Gentle Pro'),('Candela','GentleMax Pro'),
 ('Candela','GentleLase Pro'),('Candela','GentleYAG Pro'),('Lutronic','Clarity II')) v(mf,m)
JOIN device_manufacturers d ON d.name_en=v.mf;
INSERT INTO product_compatibility(product_id,model_id,state,evidence)
SELECT i.id,dm.id,'needs-review','Derived only from product name text; not verified.'
FROM (VALUES ('dual-di','Pro Series'),('sapphire','Pro Series'),('window-holder','Gentle Pro'),
 ('hp-cover','GentleMax Pro'),('hp-cover','GentleLase Pro'),('hp-cover','GentleYAG Pro'),('clarity-cryogen','Clarity II')) v(k,model)
JOIN inserted i USING(k) JOIN device_models dm ON dm.name_en=v.model;

DO $$ DECLARE n int; BEGIN
  SELECT count(*) INTO n FROM products; IF n <> 15 THEN RAISE EXCEPTION 'final products %', n; END IF;
  SELECT count(*) INTO n FROM products WHERE status<>'draft'; IF n <> 0 THEN RAISE EXCEPTION 'non-draft %', n; END IF;
  SELECT count(*) INTO n FROM categories; IF n <> 6 THEN RAISE EXCEPTION 'categories %', n; END IF;
  SELECT count(*) INTO n FROM product_media; IF n <> 69 THEN RAISE EXCEPTION 'media %', n; END IF;
  SELECT count(*) INTO n FROM (SELECT product_id FROM product_media GROUP BY 1 HAVING count(*) FILTER (WHERE "primary")<>1) x;
  IF n <> 0 THEN RAISE EXCEPTION 'products without exactly one primary %', n; END IF;
END $$;
COMMIT;
