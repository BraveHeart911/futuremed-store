-- Owner approval required before applying to Development. Never runs at startup.
-- Additive fields and nullable legacy email preserve every historical request.
BEGIN;
ALTER TABLE maintenance_requests ADD COLUMN IF NOT EXISTS manufacturer text;
ALTER TABLE maintenance_requests ADD COLUMN IF NOT EXISTS model text;
ALTER TABLE maintenance_requests ALTER COLUMN email DROP NOT NULL;
ALTER TABLE maintenance_requests ALTER COLUMN message DROP NOT NULL;
CREATE TABLE IF NOT EXISTS maintenance_request_photos (
  id serial PRIMARY KEY,
  request_id integer NOT NULL REFERENCES maintenance_requests(id) ON DELETE CASCADE,
  mime text NOT NULL CHECK (mime IN ('image/jpeg', 'image/png', 'image/webp')),
  size integer NOT NULL CHECK (size > 0 AND size <= 4194304),
  data bytea NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (octet_length(data) = size)
);
CREATE INDEX IF NOT EXISTS maintenance_request_photos_request_idx ON maintenance_request_photos(request_id);
COMMIT;
