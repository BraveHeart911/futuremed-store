#!/usr/bin/env bash
# Super Admin bootstrap/authentication E2E runner. Development only; never touches Production.
#
# - If all four ADMIN_* secrets are present: MODE=permanent. Tests run against the running Development
#   API/frontend and the Development database, which bootstraps the two permanent accounts from those secrets.
# - If any secret is missing: MODE=isolated. Everything runs against a throwaway /tmp PostgreSQL cluster
#   (schema only) with synthetic credentials generated for this run; all of it is destroyed afterwards.
#
# Secret values are never echoed. `set -x` must stay off.
set -euo pipefail
set +x
cd "$(dirname "$0")/.."
ROOT=$PWD

present=0
for k in ADMIN_PRIMARY_EMAIL ADMIN_PRIMARY_PASSWORD ADMIN_SECONDARY_EMAIL ADMIN_SECONDARY_PASSWORD; do
  if [ -n "${!k:-}" ]; then echo "secret $k: present"; present=$((present+1)); else echo "secret $k: missing"; fi
done

(cd artifacts/api-server && pnpm -s run build >/dev/null)

if [ "$present" -eq 4 ]; then
  echo "MODE=permanent (Development database, owner secrets)"
  MODE=permanent E2E_DATABASE_URL="$DATABASE_URL" E2E_API_BASE="http://localhost:8080" E2E_WEB_BASE="http://localhost:80" \
    pnpm -s --filter @workspace/api-server exec tsx --test --test-concurrency=1 integration/admin-auth.e2e.ts
  exit $?
fi

echo "MODE=isolated (temporary database, synthetic credentials). Permanent provisioning is BLOCKED."
# Synthetic credentials must not leak into child processes that don't need them.
unset ADMIN_PRIMARY_EMAIL ADMIN_PRIMARY_PASSWORD ADMIN_SECONDARY_EMAIL ADMIN_SECONDARY_PASSWORD
T=$(mktemp -d /tmp/fmc-admin-e2e-XXXX)
cleanup() {
  pg_ctl -D "$T/data" -m immediate stop >/dev/null 2>&1 || true
  rm -rf "$T"
  unset SYN_EMAIL_1 SYN_EMAIL_2 SYN_PASSWORD_1 SYN_PASSWORD_2
  echo "cleanup: temporary database, frontend build and synthetic credentials destroyed"
}
trap cleanup EXIT
initdb -D "$T/data" -U e2e -A trust >/dev/null
pg_ctl -D "$T/data" -o "-p 55442 -k $T -c listen_addresses=''" -l "$T/pg.log" -w start >/dev/null
createdb -h "$T" -p 55442 -U e2e fmc_e2e
DBURL="postgresql://e2e@localhost/fmc_e2e?host=$T&port=55442"
pg_dump --schema-only --no-owner --no-acl "$DATABASE_URL" | psql -q "$DBURL" >/dev/null
psql -q "$DBURL" -c "INSERT INTO referral_settings(id) VALUES(1) ON CONFLICT DO NOTHING;
  INSERT INTO analytics_settings(id) VALUES(1) ON CONFLICT DO NOTHING;
  INSERT INTO erp_settings(id,ownership) VALUES(1,'{}') ON CONFLICT DO NOTHING;"

# Frontend build served by the test's own proxy (does not touch the running dev server or its dist folder).
(cd artifacts/fmc-store && PORT=1 BASE_PATH=/ pnpm -s exec vite build --config vite.config.ts --outDir "$T/web" --emptyOutDir >/dev/null 2>&1)

rnd() { head -c 32 /dev/urandom | base64 | tr -dc 'A-Za-z0-9' | head -c 28; }
export SYN_EMAIL_1="synthetic-primary-$(rnd | head -c 6 | tr 'A-Z' 'a-z')@example.invalid"
export SYN_EMAIL_2="synthetic-secondary-$(rnd | head -c 6 | tr 'A-Z' 'a-z')@example.invalid"
export SYN_PASSWORD_1="Syn1-$(rnd)" SYN_PASSWORD_2="Syn2-$(rnd)"

MODE=isolated E2E_DATABASE_URL="$DBURL" E2E_WEB_DIR="$T/web" \
  pnpm -s --filter @workspace/api-server exec tsx --test --test-concurrency=1 integration/admin-auth.e2e.ts
