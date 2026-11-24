---
name: Isolated integration tests
description: How API integration tests run without touching the project DB or real admin secrets.
---
API integration tests run against a throwaway /tmp Postgres cluster seeded with the dev SCHEMA only, with per-run generated test admin credentials.
**Why:** owner forbids test records in the dev catalog and admin secrets are owner-only; real data must stay untouched.
**How to apply:** extend the existing isolated runner rather than creating fixtures in DATABASE_URL; never reuse real ADMIN_* secrets in tests.
