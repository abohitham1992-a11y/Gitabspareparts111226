/*
# Require sign-in: remove anonymous access to workspace data

1. Purpose
- The workspace now requires an email/password sign-in. The previous "public workspace"
  policies that allowed the anonymous (anon) role to read and write inventory data are
  removed so that only signed-in, active users can reach the data.

2. Modified tables (policies only — no columns or rows change)
- `parts`: DROP policy "Public can read parts"; REVOKE anon SELECT.
- `spare_parts`: DROP the four "Public can ..." policies (SELECT, INSERT, UPDATE, DELETE);
  REVOKE anon privileges. Signed-in, active users keep full CRUD through the existing
  role-based policies (admin/supervisor/inventory_manager), and every signed-in active
  user keeps read access.
- `purchase_orders`: DROP the four "Public can ..." policies; REVOKE anon privileges.
  Signed-in role-based policies remain.
- `purchase_requests`: DROP policy "Public can read purchase requests"; REVOKE anon SELECT.

3. Views
- REVOKE SELECT on the four dashboard views from anon (they are security_invoker views,
  so anon previously reached the underlying data through them).

4. Security notes
- The `users` table was never readable/writable by anon and is unchanged.
- `activity_log` keeps SELECT/INSERT for anon+authenticated (sign-in events are logged
  from the client before/while a session is established; entries contain no secrets).
- This migration is idempotent: DROP POLICY IF EXISTS and REVOKE are safe to re-run.
*/

-- parts
DROP POLICY IF EXISTS "Public can read parts" ON public.parts;
REVOKE SELECT ON public.parts FROM anon;

-- spare_parts
DROP POLICY IF EXISTS "Public can read spare parts" ON public.spare_parts;
DROP POLICY IF EXISTS "Public can create spare parts" ON public.spare_parts;
DROP POLICY IF EXISTS "Public can update spare parts" ON public.spare_parts;
DROP POLICY IF EXISTS "Public can delete spare parts" ON public.spare_parts;
REVOKE SELECT, INSERT, UPDATE, DELETE ON public.spare_parts FROM anon;

-- purchase_orders
DROP POLICY IF EXISTS "Public can read purchase orders" ON public.purchase_orders;
DROP POLICY IF EXISTS "Public can create purchase orders" ON public.purchase_orders;
DROP POLICY IF EXISTS "Public can update purchase orders" ON public.purchase_orders;
DROP POLICY IF EXISTS "Public can delete purchase orders" ON public.purchase_orders;
REVOKE SELECT, INSERT, UPDATE, DELETE ON public.purchase_orders FROM anon;

-- purchase_requests
DROP POLICY IF EXISTS "Public can read purchase requests" ON public.purchase_requests;
REVOKE SELECT ON public.purchase_requests FROM anon;

-- dashboard views
REVOKE SELECT ON public.v_inventory_summary FROM anon;
REVOKE SELECT ON public.v_inventory_value_by_manufacturer FROM anon;
REVOKE SELECT ON public.v_monthly_consumption FROM anon;
REVOKE SELECT ON public.v_stock_by_criticality FROM anon;
