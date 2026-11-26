-- Read-only deterministic fingerprints; output contains no records or credentials.
BEGIN READ ONLY;
SET LOCAL TIME ZONE 'UTC';
SET LOCAL DateStyle = 'ISO';
SELECT format(
  'SELECT %L::text, count(*), md5(COALESCE(string_agg(r::text, E''\n'' ORDER BY r::text COLLATE "C"), '''')) FROM public.%I r;',
  tablename, tablename)
FROM pg_tables WHERE schemaname='public' ORDER BY tablename COLLATE "C"
\gexec
COMMIT;
