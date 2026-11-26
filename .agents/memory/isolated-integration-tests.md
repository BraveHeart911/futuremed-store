---
name: Isolated integration tests
description: How API integration tests run without touching the project DB or real admin secrets.
---
API integration tests run against a throwaway /tmp Postgres cluster seeded with the dev SCHEMA only, with per-run generated test admin credentials.
**Why:** owner forbids test records in the dev catalog and admin secrets are owner-only; real data must stay untouched.
**How to apply:** extend the existing isolated runner rather than creating fixtures in DATABASE_URL; never reuse real ADMIN_* secrets in tests.

All write-capable tests, including admin authentication/browser tests, must use a disposable local database and synthetic accounts, never the existing Development database or permanent admin credentials.
**Why:** the owner's controlled-integration instructions explicitly prohibit permanent-mode testing, even when an old runner labels its payloads non-mutating.
**How to apply:** the legacy admin-auth runner auto-selects permanent mode when all four admin secrets exist. Remove those environment variables from the test process before launching the isolated runner. Never let fixtures enter the real catalog. Keep customer login disabled until authorized.

For acceptance that specifically requires the actual catalog photographs and commercial displays, a read-only catalog-only snapshot may populate the disposable database; authentication still uses synthetic accounts.
**Why:** the owner required verification of the actual draft catalog while prohibiting test writes against Development.
**How to apply:** never copy real admins, sessions, customers or orders. Keep schema-only synthetic fixtures as the default for write-capable commerce tests, and verify Development fingerprints separately.
