---
name: Isolated integration tests
description: How API integration tests run without touching the project DB or real admin secrets.
---
API integration tests run against a throwaway /tmp Postgres cluster seeded with the dev SCHEMA only, with per-run generated test admin credentials.
**Why:** owner forbids test records in the dev catalog and admin secrets are owner-only; real data must stay untouched.
**How to apply:** extend the existing isolated runner rather than creating fixtures in DATABASE_URL; never reuse real ADMIN_* secrets in tests.

Admin auth E2E runner auto-selects mode: all four ADMIN_* secrets present → permanent (dev DB, owner accounts, non-mutating payloads); otherwise isolated with synthetic creds. Owner wants admin accounts tested automatically, never by manual owner login.
Customer login stays disabled until the owner says full platform testing is complete.
**Why:** owner instruction 2026-11-24.
