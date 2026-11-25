---
name: Test login rate limits
description: Why integration tests share one admin session and admin-routes must reject empty bodies.
---
- The admin login has a global cap (30/min) on top of per-IP limits. New integration tests reuse one shared admin session instead of logging in per test, or the suite hits 429.
  **Why:** adding ~5 more logins pushed the isolated suite over the global cap.
- The admin-auth e2e parses every `/admin` route from source and POSTs `{}` with valid CSRF; it requires a 4xx. Any new state-changing admin POST must reject an empty body (e.g. require `{confirm:true}`).
  **How to apply:** when adding admin POST routes with no required input, add an explicit confirmation field.
- Draft-preview browser check (`integration/draft-preview.e2e.ts`) runs against the dev app; in mobile widths the logout button is hidden, so wait for "attached", not "visible".
