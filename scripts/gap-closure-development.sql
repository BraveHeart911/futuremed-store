-- Additive, idempotent schema for the gap-closure update. Development only. Names match the Drizzle schema.
-- No existing row is modified: only new nullable columns, new tables and constraints on empty/new data.
BEGIN;

-- Immutable per-line and per-order totals snapshots (discount allocation, line total, taxable base, shipping).
ALTER TABLE order_items ADD COLUMN IF NOT EXISTS discount_amount numeric(10,2);
ALTER TABLE order_items ADD COLUMN IF NOT EXISTS line_total numeric(10,2);
ALTER TABLE orders ADD COLUMN IF NOT EXISTS taxable_base numeric(10,2);
ALTER TABLE orders ADD COLUMN IF NOT EXISTS shipping_total numeric(10,2);
ALTER TABLE orders ADD COLUMN IF NOT EXISTS wallet_applied numeric(10,2);

-- ERP outbox (dry-run): richer state machine, retry metadata and reconciliation fields.
ALTER TABLE erp_sync_jobs ADD COLUMN IF NOT EXISTS order_id integer;
ALTER TABLE erp_sync_jobs ADD COLUMN IF NOT EXISTS revision integer NOT NULL DEFAULT 0;
ALTER TABLE erp_sync_jobs ADD COLUMN IF NOT EXISTS payload jsonb;
ALTER TABLE erp_sync_jobs ADD COLUMN IF NOT EXISTS max_attempts integer NOT NULL DEFAULT 5;
ALTER TABLE erp_sync_jobs ADD COLUMN IF NOT EXISTS next_attempt_at timestamptz;
ALTER TABLE erp_sync_jobs ADD COLUMN IF NOT EXISTS ack jsonb;
ALTER TABLE erp_sync_jobs ADD COLUMN IF NOT EXISTS reconciled_at timestamptz;
ALTER TABLE erp_sync_jobs ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();
DO $$ BEGIN
  ALTER TABLE erp_sync_jobs ADD CONSTRAINT erp_sync_jobs_status_check
    CHECK (status IN ('dry_run','queued','done','pending','previewed','blocked','failed','retryable','reconciled'));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- Admin-managed warranty information. Nothing is public until an Admin marks owner-approved text as approved.
CREATE TABLE IF NOT EXISTS warranty_entries (
  id serial PRIMARY KEY,
  brand text NOT NULL,
  scope text NOT NULL,
  terms_ar text NOT NULL,
  terms_en text NOT NULL,
  approved boolean NOT NULL DEFAULT false,
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now()
);

COMMIT;
