# Working on the FMC Store outside Replit

The project is a pnpm workspace (Node 24, PostgreSQL 16). Replit's router normally sends `/api` to the API server;
locally, the storefront dev server forwards `/api` itself when `API_PROXY` is set.

## One-time setup

```bash
pnpm install
createdb fmc_dev                                   # any disposable local PostgreSQL database
export DATABASE_URL="postgresql://localhost/fmc_dev"
pnpm --filter @workspace/db run push               # create tables in the LOCAL database only
psql "$DATABASE_URL" -f scripts/migrations/maintenance-request-photos.sql
psql "$DATABASE_URL" -f scripts/append-only-development.sql
```

Never point `DATABASE_URL` at the Replit Development or Production database from a local machine.
Use synthetic sample data locally; real catalogue data stays in Replit.

## Run

```bash
# Terminal 1 — API on :8080 (local-only admin accounts, never the real ones)
export DATABASE_URL="postgresql://localhost/fmc_dev"
export ADMIN_PRIMARY_EMAIL=owner@local.test ADMIN_PRIMARY_PASSWORD='choose-a-local-password'
export ADMIN_SECONDARY_EMAIL=second@local.test ADMIN_SECONDARY_PASSWORD='choose-another-one'
cd artifacts/api-server && pnpm run build && PORT=8080 NODE_ENV=development node dist/index.mjs

# Terminal 2 — storefront on :5173
cd artifacts/fmc-store && API_PROXY=http://localhost:8080 PORT=5173 BASE_PATH=/ pnpm exec vite --config vite.config.ts
```

## Checks before handing work back

```bash
pnpm run typecheck
DATABASE_URL=... pnpm --filter @workspace/api-server run test               # unit tests
DATABASE_URL=... pnpm --filter @workspace/api-server run test:integration   # disposable DB, schema only
PORT=5173 BASE_PATH=/ pnpm run build
```

`test:integration` creates its own throwaway cluster with `initdb`; run it as a non-root user.

## Handing work back to Replit

Push a feature branch to GitHub and ask the owner to review it. Merging into the branch Replit runs, schema
changes, product publication and deployment all need the owner's explicit approval (see `replit.md`).
