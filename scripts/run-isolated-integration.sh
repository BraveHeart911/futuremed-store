#!/usr/bin/env bash
# Runs API integration tests against a throwaway local PostgreSQL cluster in /tmp.
# Copies the development SCHEMA only (no data). Never writes to the project database.
set -euo pipefail
cd "$(dirname "$0")/.."
T=$(mktemp -d /tmp/fmc-it-XXXX)
cleanup() { [ -n "${SRV:-}" ] && kill "$SRV" 2>/dev/null || true; pg_ctl -D "$T/data" -m immediate stop >/dev/null 2>&1 || true; rm -rf "$T"; }
trap cleanup EXIT
initdb -D "$T/data" -U it -A trust >/dev/null
pg_ctl -D "$T/data" -o "-p 55441 -k $T -c listen_addresses=''" -l "$T/pg.log" -w start >/dev/null
createdb -h "$T" -p 55441 -U it fmc_it
IT_DB="postgresql://it@localhost/fmc_it?host=$T&port=55441"
pg_dump --schema-only --no-owner --no-acl "$DATABASE_URL" | psql -q "$IT_DB" >/dev/null
psql -v ON_ERROR_STOP=1 -q "$IT_DB" -f scripts/migrations/maintenance-request-photos.sql >/dev/null
psql -q "$IT_DB" -c "INSERT INTO referral_settings(id) VALUES(1) ON CONFLICT DO NOTHING; INSERT INTO analytics_settings(id) VALUES(1) ON CONFLICT DO NOTHING;
  INSERT INTO erp_settings(id,ownership) VALUES(1,'{}') ON CONFLICT DO NOTHING;"
rnd() { head -c 24 /dev/urandom | base64 | tr -dc 'A-Za-z0-9' | head -c 24; }
# Test-only credentials, generated per run, never stored and unrelated to the real admin secrets.
export ADMIN_PRIMARY_EMAIL="it-one@example.test" ADMIN_SECONDARY_EMAIL="it-two@example.test"
export ADMIN_PRIMARY_PASSWORD="It1-$(rnd)" ADMIN_SECONDARY_PASSWORD="It2-$(rnd)"
(cd artifacts/api-server && pnpm -s run build >/dev/null)
DATABASE_URL="$IT_DB" PORT=18931 NODE_ENV=development node artifacts/api-server/dist/index.mjs > "$T/api.log" 2>&1 &
SRV=$!
for _ in $(seq 60); do curl -sf http://localhost:18931/api/healthz >/dev/null 2>&1 && break; sleep 0.5; done
IT_BASE=http://localhost:18931 IT_DATABASE_URL="$IT_DB" pnpm -s --filter @workspace/api-server exec tsx --test integration/isolated.integration.ts
