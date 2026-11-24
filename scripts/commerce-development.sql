-- Development-only additive migration for customers, referrals, wallet, coupons, analytics, ERP queue.
\set ON_ERROR_STOP on
BEGIN;
ALTER TABLE products RENAME CONSTRAINT products_barcode_key TO products_barcode_unique;
ALTER TABLE super_admins RENAME CONSTRAINT super_admins_email_key TO super_admins_email_unique;
ALTER TABLE super_admins RENAME CONSTRAINT super_admins_slot_check TO super_admin_two_slots;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS subtotal numeric(10,2), ADD COLUMN IF NOT EXISTS discount_total numeric(10,2),
  ADD COLUMN IF NOT EXISTS discount_snapshot jsonb, ADD COLUMN IF NOT EXISTS settled_at timestamptz,
  ADD COLUMN IF NOT EXISTS refunded_amount numeric(10,2);
CREATE TABLE companies(id serial PRIMARY KEY, name text NOT NULL, identity_key text CONSTRAINT companies_identity_key_unique UNIQUE,
  billing_name text, vat_number text, status text NOT NULL DEFAULT 'active', created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT company_status CHECK (status IN ('active','suspended')));
CREATE TABLE company_addresses(id serial PRIMARY KEY, company_id integer NOT NULL REFERENCES companies(id), label text NOT NULL,
  city text, address_line text NOT NULL, is_billing boolean NOT NULL DEFAULT false);
CREATE TABLE customer_users(id serial PRIMARY KEY, company_id integer NOT NULL REFERENCES companies(id),
  email text NOT NULL CONSTRAINT customer_users_email_unique UNIQUE, phone text, verified_at timestamptz, created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE order_claims(order_id integer PRIMARY KEY REFERENCES orders(id), company_id integer NOT NULL REFERENCES companies(id),
  method text NOT NULL, claimed_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE referral_settings(id integer PRIMARY KEY DEFAULT 1, reward_sar numeric(10,2) NOT NULL DEFAULT 500,
  threshold_sar numeric(12,2) NOT NULL DEFAULT 10000, enabled boolean NOT NULL DEFAULT false, updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT referral_settings_singleton CHECK (id = 1));
INSERT INTO referral_settings(id) VALUES (1);
CREATE TABLE referral_codes(code text PRIMARY KEY, company_id integer NOT NULL CONSTRAINT referral_codes_company_id_unique UNIQUE REFERENCES companies(id),
  created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE referrals(id serial PRIMARY KEY, referrer_company_id integer NOT NULL REFERENCES companies(id),
  referred_company_id integer NOT NULL CONSTRAINT referrals_referred_company_id_unique UNIQUE REFERENCES companies(id),
  code text NOT NULL, status text NOT NULL DEFAULT 'pending', created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT no_self_referral CHECK (referrer_company_id <> referred_company_id));
CREATE TABLE wallet_ledger(id serial PRIMARY KEY, company_id integer NOT NULL REFERENCES companies(id), kind text NOT NULL,
  amount numeric(12,2) NOT NULL, order_id integer, referral_id integer,
  idempotency_key text NOT NULL CONSTRAINT wallet_ledger_idempotency_key_unique UNIQUE, note text, created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT wallet_kind CHECK (kind IN ('referral_credit','redemption','reversal','adjustment')));
CREATE TABLE coupons(id serial PRIMARY KEY, code text NOT NULL CONSTRAINT coupons_code_unique UNIQUE, campaign_name text NOT NULL, season text,
  kind text NOT NULL, value numeric(10,2) NOT NULL, product_ids integer[], category_ids integer[], min_order_sar numeric(12,2),
  starts_at timestamptz, ends_at timestamptz, usage_limit integer, per_company_limit integer, stackable boolean NOT NULL DEFAULT false,
  active boolean NOT NULL DEFAULT false, banner_ar text, banner_en text, created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT coupon_kind CHECK (kind IN ('percent','fixed')),
  CONSTRAINT coupon_value CHECK (value > 0 AND (kind <> 'percent' OR value <= 100)));
CREATE TABLE coupon_redemptions(id serial PRIMARY KEY, coupon_id integer NOT NULL REFERENCES coupons(id), order_id integer NOT NULL REFERENCES orders(id),
  company_id integer, discount_sar numeric(12,2) NOT NULL, snapshot jsonb NOT NULL, created_at timestamptz NOT NULL DEFAULT now());
CREATE UNIQUE INDEX coupon_redemption_once_per_order ON coupon_redemptions(coupon_id, order_id);
CREATE TABLE analytics_events(id serial PRIMARY KEY, visitor_id text NOT NULL, session_id text NOT NULL, authenticated boolean NOT NULL DEFAULT false,
  name text NOT NULL, path text, product_id integer, category_id integer, device_category text, utm_source text, utm_medium text,
  utm_campaign text, referrer_host text, search_length integer, created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE analytics_settings(id integer PRIMARY KEY DEFAULT 1, retention_days integer NOT NULL DEFAULT 180,
  CONSTRAINT analytics_settings_singleton CHECK (id = 1), CONSTRAINT retention_range CHECK (retention_days BETWEEN 7 AND 730));
INSERT INTO analytics_settings(id) VALUES (1);
CREATE TABLE erp_settings(id integer PRIMARY KEY DEFAULT 1, provider text NOT NULL DEFAULT 'smartlife', ownership jsonb NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now(), CONSTRAINT erp_settings_singleton CHECK (id = 1));
INSERT INTO erp_settings(id, ownership) VALUES (1, '{"content":"futuremed","media":"futuremed","categories":"futuremed","compatibility":"futuremed","price":"erp","stock":"erp","tax":"erp","invoices":"erp","settlement":"erp"}');
CREATE TABLE erp_sync_jobs(id serial PRIMARY KEY, provider text NOT NULL, entity text NOT NULL, external_id text NOT NULL,
  idempotency_key text NOT NULL CONSTRAINT erp_sync_jobs_idempotency_key_unique UNIQUE, status text NOT NULL, attempts integer NOT NULL DEFAULT 0,
  last_error text, created_at timestamptz NOT NULL DEFAULT now());
COMMIT;
