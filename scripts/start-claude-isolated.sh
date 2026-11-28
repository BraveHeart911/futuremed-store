#!/usr/bin/env bash
# Disposable schema-only clone; never imports records or writes to Development.
set -euo pipefail
set +x
cd "$(dirname "$0")/.."
T=$(mktemp -d /tmp/fmc-claude-XXXX)
cleanup() {
  [ -z "${SRV:-}" ] || kill "$SRV" 2>/dev/null || true
  pg_ctl -D "$T/data" -m immediate stop >/dev/null 2>&1 || true
  rm -rf "$T"
  rm -f /tmp/fmc-claude-runtime.json
}
trap cleanup EXIT
initdb -D "$T/data" -U fixture -A trust >/dev/null
pg_ctl -D "$T/data" -o "-p 55444 -k $T -c listen_addresses=''" -l "$T/pg.log" -w start >/dev/null
createdb -h "$T" -p 55444 -U fixture fixture
TEST_DB="postgresql://fixture@localhost/fixture?host=$T&port=55444"
pg_dump --schema-only --no-owner --no-acl "$DATABASE_URL" | psql -v ON_ERROR_STOP=1 -q "$TEST_DB" >/dev/null
if [ "${MAINTENANCE_FIXTURE:-0}" = 1 ]; then
  # Explicit fixture opt-in. This URL always belongs to the disposable cluster above.
  psql -v ON_ERROR_STOP=1 -q "$TEST_DB" -f scripts/migrations/maintenance-request-photos.sql >/dev/null
fi
if [ "${CLONE_CATALOG:-0}" = 1 ]; then
  # Read-only snapshot of catalog/media only. Never copy admins, sessions, customers or orders.
  pg_dump --data-only --no-owner --no-acl --disable-triggers \
    -t categories -t device_manufacturers -t device_models -t products \
    -t product_compatibility -t product_media -t product_variants -t media_files \
    "$DATABASE_URL" | psql -v ON_ERROR_STOP=1 -q "$TEST_DB" >/dev/null
fi
pnpm --filter @workspace/api-server run build
(cd artifacts/fmc-store && PORT=5099 BASE_PATH=/ pnpm exec vite build --outDir "$T/web" --emptyOutDir)
# No owner's credentials are passed to the isolated harness or its API.
env -u ADMIN_PRIMARY_EMAIL -u ADMIN_PRIMARY_PASSWORD -u ADMIN_SECONDARY_EMAIL -u ADMIN_SECONDARY_PASSWORD \
  DATABASE_URL="$TEST_DB" E2E_WEB_DIR="$T/web" CLONE_CATALOG="${CLONE_CATALOG:-0}" \
  pnpm --filter @workspace/api-server exec tsx integration/claude-review-server.ts &
SRV=$!
wait "$SRV"
