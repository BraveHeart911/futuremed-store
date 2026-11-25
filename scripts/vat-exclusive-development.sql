-- Owner decision (2026-11-25): all Smart Life sale prices are VAT-EXCLUSIVE; VAT is added on top at checkout/invoice.
-- DEVELOPMENT ONLY. Changes only the price-tax-treatment field of the 15 Draft products (34–48) and their 9 packs.
-- Prices, VAT rates (including NULL for 45/47/48), barcodes, status, names, categories and media are untouched.
-- Idempotent: re-running changes nothing.
BEGIN;
DO $$
DECLARE n int;
BEGIN
  SELECT count(*) INTO n FROM products WHERE id BETWEEN 34 AND 48 AND status = 'draft';
  IF n <> 15 THEN RAISE EXCEPTION 'expected 15 draft products 34-48, found %', n; END IF;
  SELECT count(*) INTO n FROM product_variants WHERE product_id BETWEEN 34 AND 48;
  IF n <> 9 THEN RAISE EXCEPTION 'expected 9 variants, found %', n; END IF;
  IF EXISTS (SELECT 1 FROM orders) THEN RAISE EXCEPTION 'orders exist; stop'; END IF;
END $$;

INSERT INTO security_audit(admin_slot, action, resource, outcome)
SELECT NULL, 'tax-inclusion-exclusive', 'product:' || id, 'owner-decision-smartlife-vat-exclusive'
FROM products WHERE id BETWEEN 34 AND 48 AND price_tax_inclusion <> 'exclusive';
INSERT INTO security_audit(admin_slot, action, resource, outcome)
SELECT NULL, 'tax-inclusion-exclusive', 'variant:' || id, 'owner-decision-smartlife-vat-exclusive'
FROM product_variants WHERE product_id BETWEEN 34 AND 48 AND price_tax_inclusion <> 'exclusive';

UPDATE products SET price_tax_inclusion = 'exclusive' WHERE id BETWEEN 34 AND 48 AND price_tax_inclusion <> 'exclusive';
UPDATE product_variants SET price_tax_inclusion = 'exclusive' WHERE product_id BETWEEN 34 AND 48 AND price_tax_inclusion <> 'exclusive';

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM products WHERE id BETWEEN 34 AND 48 AND (price_tax_inclusion <> 'exclusive' OR status <> 'draft')) THEN RAISE EXCEPTION 'product check failed'; END IF;
  IF EXISTS (SELECT 1 FROM product_variants WHERE product_id BETWEEN 34 AND 48 AND price_tax_inclusion <> 'exclusive') THEN RAISE EXCEPTION 'variant check failed'; END IF;
  IF EXISTS (SELECT 1 FROM products WHERE id IN (45,47,48) AND vat_rate IS NOT NULL) THEN RAISE EXCEPTION 'unresolved products must keep NULL VAT'; END IF;
END $$;
COMMIT;
