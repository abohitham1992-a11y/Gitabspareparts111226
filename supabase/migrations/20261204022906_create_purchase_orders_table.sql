/*
# Create purchase_orders table for Purchase Tracking module

1. New Tables
- `purchase_orders` — one row per purchase indent tracked from request to delivery.
  - `id` (uuid, primary key, default gen_random_uuid())
  - `indent_number` (text, not null, unique) — the indent/reference number of the purchase request.
  - `sp_number` (text, not null) — the spare part (SP) number.
  - `material_number` (text, not null) — the SAP material number.
  - `vendor` (text, not null) — supplier / vendor name.
  - `quantity` (integer, not null, default 1, check > 0) — ordered quantity.
  - `request_date` (date, not null) — date the purchase was requested.
  - `expected_arrival_date` (date, nullable) — expected arrival date from the vendor.
  - `status` (text, not null, default 'waiting_rfq') — one of: waiting_rfq, quotation_received, approved, ordered, shipped, received.
  - `created_at`, `updated_at` (timestamptz, default now())
2. Indexes
- `purchase_orders_status_idx` on `status` for status filtering.
- `purchase_orders_request_date_idx` on `request_date` for date sorting/filtering.
- `purchase_orders_indent_number_idx` on `indent_number` (unique index created by the UNIQUE constraint).
3. Security
- Enable RLS on `purchase_orders`.
- Grant SELECT, INSERT, UPDATE, DELETE to `anon` + `authenticated` (single-tenant app, no sign-in; data is intentionally shared).
- Four separate policies (select/insert/update/delete) allowing anon + authenticated full access, matching the public access pattern used by the rest of this app.
4. Notes
- No user_id column: the app has no sign-in, so no ownership scoping is required.
- No destructive operations; the table is created with IF NOT EXISTS and policies are dropped/recreated for idempotency.
*/

CREATE TABLE IF NOT EXISTS purchase_orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  indent_number text NOT NULL UNIQUE,
  sp_number text NOT NULL,
  material_number text NOT NULL,
  vendor text NOT NULL,
  quantity integer NOT NULL DEFAULT 1 CHECK (quantity > 0),
  request_date date NOT NULL DEFAULT CURRENT_DATE,
  expected_arrival_date date,
  status text NOT NULL DEFAULT 'waiting_rfq' CHECK (status = ANY (ARRAY['waiting_rfq'::text, 'quotation_received'::text, 'approved'::text, 'ordered'::text, 'shipped'::text, 'received'::text])),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS purchase_orders_status_idx ON purchase_orders (status);
CREATE INDEX IF NOT EXISTS purchase_orders_request_date_idx ON purchase_orders (request_date);

ALTER TABLE purchase_orders ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, UPDATE, DELETE ON purchase_orders TO anon, authenticated;

DROP POLICY IF EXISTS "purchase_orders_select" ON purchase_orders;
CREATE POLICY "purchase_orders_select" ON purchase_orders
FOR SELECT TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "purchase_orders_insert" ON purchase_orders;
CREATE POLICY "purchase_orders_insert" ON purchase_orders
FOR INSERT TO anon, authenticated WITH CHECK (true);

DROP POLICY IF EXISTS "purchase_orders_update" ON purchase_orders;
CREATE POLICY "purchase_orders_update" ON purchase_orders
FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "purchase_orders_delete" ON purchase_orders;
CREATE POLICY "purchase_orders_delete" ON purchase_orders
FOR DELETE TO anon, authenticated USING (true);
