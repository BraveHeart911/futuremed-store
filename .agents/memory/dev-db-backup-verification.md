---
name: Dev DB backup verification
description: How to verify a one-time development database dump restores faithfully, and the false mismatches to avoid.
---

Verify a dev dump by restoring it into a throwaway local PostgreSQL cluster in /tmp (initdb + pg_ctl on a unix socket), never as an extra database/schema under the managed database, then compare per-table counts and content hashes.

**Why:** comparing hashes of `string_agg(row::text ORDER BY row::text)` gave a false mismatch on `products` because the managed DB and local cluster use different default collations; timestamptz text also depends on session TimeZone.

**How to apply:** set `PGOPTIONS="-c TimeZone=UTC -c DateStyle=ISO"` on both sides and order with `COLLATE "C"`. Keep dumps in gitignored + replitignored `/db-backups/`; the owner requires a verified backup before any destructive catalog change.
