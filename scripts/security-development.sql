-- Additive, development-only migration. Not a startup or deployment hook.
BEGIN;
CREATE TABLE IF NOT EXISTS super_admins (
 slot smallint PRIMARY KEY CHECK (slot IN (1,2)), email text UNIQUE NOT NULL,
 password_hash text NOT NULL, active boolean NOT NULL DEFAULT true,
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS admin_sessions (
 token_hash text PRIMARY KEY, admin_slot smallint NOT NULL REFERENCES super_admins(slot),
 created_at timestamptz NOT NULL DEFAULT now(), last_seen_at timestamptz NOT NULL DEFAULT now(),
 expires_at timestamptz NOT NULL
);
CREATE TABLE IF NOT EXISTS security_audit (
 id serial PRIMARY KEY, admin_slot smallint, action text NOT NULL,
 resource text NOT NULL, outcome text NOT NULL, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS maintenance_requests (
 id serial PRIMARY KEY, service text NOT NULL, name text NOT NULL, email text NOT NULL,
 phone text NOT NULL, message text NOT NULL, status text NOT NULL DEFAULT 'new',
 created_at timestamptz NOT NULL DEFAULT now()
);
COMMIT;
