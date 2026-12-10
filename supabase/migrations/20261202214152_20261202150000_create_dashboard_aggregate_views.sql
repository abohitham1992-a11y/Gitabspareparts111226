/*
# Dashboard aggregate views for the Dashboard page

1. Purpose
   - The new Dashboard shows KPI numbers and three charts.
   - Aggregations run in Postgres (views) instead of fetching the whole
     spare_parts table into the browser, keeping the app safe for 50,000+ rows.

2. New Views (all in `public`, all SECURITY INVOKER)
   - `v_inventory_summary` — one row with:
     `total_parts`, `low_stock_parts` (quantity <= minimum_stock),
     `critical_parts` (criticality = 'critical'),
     `inventory_value_usd` (sum of quantity * unit_price_usd),
     `new_parts_30d` (parts created in the last 30 days).
   - `v_stock_by_criticality` — one row per criticality level with
     `total_quantity` and `parts_count`.
   - `v_inventory_value_by_manufacturer` — inventory value per manufacturer
     (the catalog groups parts by manufacturer; no separate category column exists).
   - `v_monthly_consumption` — monthly totals of requested quantities from
     `purchase_requests` (real recorded demand per month; `spare_parts` has no
     monthly consumption history, only a 3-year average column).

3. Indexes
   - `idx_spare_parts_consumption` on `spare_parts (three_year_average_consumption DESC)`
     so the "top consumed parts" query (ordered, limited) stays fast.

4. Security
   - Views are `security_invoker`, so access is decided by the underlying
     table policies (spare_parts / purchase_requests): a signed-in user with an
     active `users` row sees the aggregates; everyone else gets nothing.
   - `anon` receives NO grants on these views, matching the existing model.
   - `authenticated` receives SELECT only.

5. Notes
   - No seed/mock rows. Charts show an empty state until real data exists.
   - Re-runnable: CREATE OR REPLACE + DROP POLICY IF EXISTS / DO-block grants.
*/

CREATE OR REPLACE VIEW v_inventory_summary
WITH (security_invoker = true) AS
SELECT
  count(*)::int AS total_parts,
  (count(*) FILTER (WHERE quantity <= minimum_stock))::int AS low_stock_parts,
  (count(*) FILTER (WHERE criticality = 'critical'))::int AS critical_parts,
  COALESCE(sum(quantity * unit_price_usd), 0)::float8 AS inventory_value_usd,
  (count(*) FILTER (WHERE created_at >= now() - interval '30 days'))::int AS new_parts_30d
FROM spare_parts;

CREATE OR REPLACE VIEW v_stock_by_criticality
WITH (security_invoker = true) AS
SELECT
  criticality,
  COALESCE(sum(quantity), 0)::int AS total_quantity,
  count(*)::int AS parts_count
FROM spare_parts
GROUP BY criticality;

CREATE OR REPLACE VIEW v_inventory_value_by_manufacturer
WITH (security_invoker = true) AS
SELECT
  manufacturer,
  COALESCE(sum(quantity * unit_price_usd), 0)::float8 AS inventory_value_usd,
  count(*)::int AS parts_count
FROM spare_parts
GROUP BY manufacturer;

CREATE OR REPLACE VIEW v_monthly_consumption
WITH (security_invoker = true) AS
SELECT
  date_trunc('month', created_at)::date AS month,
  COALESCE(sum(requested_quantity), 0)::int AS requested_quantity
FROM purchase_requests
GROUP BY 1;

GRANT SELECT ON v_inventory_summary TO authenticated;
GRANT SELECT ON v_stock_by_criticality TO authenticated;
GRANT SELECT ON v_inventory_value_by_manufacturer TO authenticated;
GRANT SELECT ON v_monthly_consumption TO authenticated;

CREATE INDEX IF NOT EXISTS idx_spare_parts_consumption
ON spare_parts (three_year_average_consumption DESC);