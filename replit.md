# Future Med Company — FMC Store

An official B2B e-commerce platform for Future Med Company (FMC), a Saudi Arabian specialized supplier of laser machine spare parts, consumables, and DCD gas products for medical clinics, hospitals, and technical service teams.

## Run & Operate

- `pnpm --filter @workspace/api-server run dev` — run the API server (port 8080)
- `pnpm --filter @workspace/fmc-store run dev` — run the storefront frontend
- `pnpm run typecheck` — full typecheck across all packages
- `pnpm run build` — typecheck + build all packages
- `pnpm --filter @workspace/api-spec run codegen` — regenerate API hooks and Zod schemas from the OpenAPI spec
- Database schema changes require explicit owner approval; never run automatic schema push/import/seed.
- Required env: `DATABASE_URL` — Postgres connection string
- Optional env: `VITE_MOYASAR_PUBLISHABLE_KEY` — Moyasar publishable key for Saudi payments (Mada, Visa, Apple Pay)

## Stack

- pnpm workspaces, Node.js 24, TypeScript 5.9
- Frontend: React + Vite, Tailwind CSS, shadcn/ui, wouter, TanStack Query
- API: Express 5
- DB: PostgreSQL + Drizzle ORM
- Validation: Zod (`zod/v4`), `drizzle-zod`
- API codegen: Orval (from OpenAPI spec)
- Build: esbuild (CJS bundle)
- Payments: Moyasar (Saudi Arabia — Mada, Visa/MC, Apple Pay)

## Where things live

- DB schema: `lib/db/src/schema/` (categories, products, carts, orders, quotes)
- API spec: `lib/api-spec/openapi.yaml`
- Generated hooks: `lib/api-client-react/src/generated/`
- API routes: `artifacts/api-server/src/routes/`
- Frontend pages: `artifacts/fmc-store/src/pages/`
- FMC logo: `artifacts/fmc-store/public/fmc-logo.jpg`

## Architecture decisions

- Cart is session-based using a UUID stored in localStorage (no auth required to shop)
- Prices stored as SQL `numeric(10,2)`, converted to JS `number` in API responses
- Live payment remains disabled; existing payment foundation must not be activated without owner approval
- Admin area (`/admin/*`) uses a separate layout without public header/footer
- All prices displayed in SAR format

## Product

- **Public storefront**: Arabic-first refined homepage, approved full-frame 16:9 film, six category tiles, published products only
- **Shop**: Product catalog with category filter, search, and product detail pages
- **Cart & Checkout**: Session-based cart, Moyasar payment integration (Mada, Visa, Apple Pay, STC Pay)
- **Orders**: Order confirmation / printable invoice page
- **Quote Requests**: B2B quote request form
- **About & Contact**: Company info pages
- **Admin Dashboard**: Stats, product CRUD, order management, quote management

## User preferences

- Brand colors: primary is the dark logo green #45633E (owner, 2026-11-25); deep hero green hsl(120 28% 11%)
- No emojis in the UI
- All prices in SAR (Saudi Riyal)
- Arabic RTL and English LTR are both supported
- Payment: Moyasar (Saudi gateway — Mada, Visa/MC, Apple Pay, STC Pay)

## Gotchas

- Controlled refinements: work on a local integration branch with verified rollback and restored backup. No main merge, GitHub push, Production access, product publication or deployment without explicit owner approval.
- Automatic post-merge database push is disabled. Schema changes must first be tested on disposable PostgreSQL and then approved before any Development write.
- Write-capable tests (including Admin/browser tests) use disposable databases and synthetic credentials only. The legacy auth runner auto-selects permanent mode when all four ADMIN secrets exist: unset them in the test subprocess.
- Supplier (Smart Life) data: pack sizes live in `product_variants` (parent price/barcode stay NULL); every source row decision (applied, needs owner confirmation, no match, excluded) is recorded in the Admin-only `catalog_source_mappings` table. Re-runnable import: `scripts/smart-life-variants-development.sql` then `scripts/smart-life-import-development.sql` (Development only). Price VAT inclusion stays `unspecified` until the owner confirms.
- After OpenAPI spec changes: run `pnpm --filter @workspace/api-spec run codegen` before editing routes or frontend
- Moyasar requires `VITE_MOYASAR_PUBLISHABLE_KEY` env var — set a real key for live payments
- Admin uploads (images/GLB) are stored as bytea in `media_files` (no paid storage without owner approval) and served by `/api/media-files/:id`; draft media is admin-only
- The `@workspace/db` lib must be rebuilt (`pnpm run typecheck:libs`) when schema files change before the API server can see new exports

## Pointers

- See the `pnpm-workspace` skill for workspace structure, TypeScript setup, and package details
- Controlled Claude refinement evidence and rollback: `docs/claude-integration-review.md`
- Working outside Replit (local DB, API proxy, checks): `docs/local-development.md`
- Dev servers restrict `/@fs` to the app folder, `lib/api-client-react` and `node_modules` (`server.fs.allow`); keep it that way.
