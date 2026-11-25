-- Read-only fingerprint of owner-protected Development data. Run with PGOPTIONS="-c TimeZone=UTC -c DateStyle=ISO".
SELECT 'products', count(*), count(*) FILTER (WHERE status='draft'), md5(coalesce(string_agg(t::text, '|' ORDER BY t.id), '')) FROM products t
UNION ALL SELECT 'product_variants', count(*), count(*) FILTER (WHERE active), md5(coalesce(string_agg(t::text, '|' ORDER BY t.id), '')) FROM product_variants t
UNION ALL SELECT 'product_media', count(*), count(*) FILTER (WHERE type='image' AND publication='published'), md5(coalesce(string_agg(t::text, '|' ORDER BY t.id), '')) FROM product_media t
UNION ALL SELECT 'catalog_source_mappings', count(*), count(*) FILTER (WHERE mapping_status='APPLIED'), md5(coalesce(string_agg(t::text, '|' ORDER BY t.id), '')) FROM catalog_source_mappings t
UNION ALL SELECT 'categories', count(*), min(id), md5(coalesce(string_agg(t::text, '|' ORDER BY t.id), '')) FROM categories t
UNION ALL SELECT 'product_compatibility', count(*), 0, md5(coalesce(string_agg(t::text, '|' ORDER BY t::text COLLATE "C"), '')) FROM product_compatibility t
UNION ALL SELECT 'super_admins', count(*), count(*) FILTER (WHERE active), md5(coalesce(string_agg(slot || ':' || lower(trim(email)) || ':' || password_hash, '|' ORDER BY slot), '')) FROM super_admins
UNION ALL SELECT 'orders', count(*), 0, '' FROM orders
UNION ALL SELECT 'order_items', count(*), 0, '' FROM order_items;
