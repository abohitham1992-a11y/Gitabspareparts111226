/*
# Restore public workspace access after removing sign-in

1. Purpose
- The application now opens directly without an account screen because this is a shared, single-workspace inventory application.
- Existing inventory and purchase records remain unchanged.

2. Public tables and access
- `parts`: public read access for the catalog.
- `spare_parts`: public read, insert, update, and delete access for inventory, search, and import/export.
- `purchase_orders`: public read, insert, update, and delete access for purchase tracking.
- `purchase_requests`: public read access so dashboard consumption summaries can load.

3. Public views
- `v_inventory_summary`, `v_inventory_value_by_manufacturer`, `v_monthly_consumption`, and `v_stock_by_criticality` receive SELECT grants for the public workspace.

4. Security changes
- Grants and RLS policies are added for `anon` and `authenticated` because the frontend no longer creates a signed-in session.
- Access is intentionally shared across the single workspace; this does not add or remove any rows.

5. Important notes
- The `users` table and its role-management policies are left protected and are no longer shown in the navigation.
- Authentication records are not deleted, so the sign-in capability can be restored later from Version History if needed.
*/

GRANT SELECT ON public.parts TO anon, authenticated;
DROP POLICY IF EXISTS "Public can read parts" ON public.parts;
CREATE POLICY "Public can read parts"
ON public.parts FOR SELECT
TO anon, authenticated
USING (true);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.spare_parts TO anon, authenticated;
DROP POLICY IF EXISTS "Public can read spare parts" ON public.spare_parts;
CREATE POLICY "Public can read spare parts"
ON public.spare_parts FOR SELECT
TO anon, authenticated
USING (true);
DROP POLICY IF EXISTS "Public can create spare parts" ON public.spare_parts;
CREATE POLICY "Public can create spare parts"
ON public.spare_parts FOR INSERT
TO anon, authenticated
WITH CHECK (true);
DROP POLICY IF EXISTS "Public can update spare parts" ON public.spare_parts;
CREATE POLICY "Public can update spare parts"
ON public.spare_parts FOR UPDATE
TO anon, authenticated
USING (true)
WITH CHECK (true);
DROP POLICY IF EXISTS "Public can delete spare parts" ON public.spare_parts;
CREATE POLICY "Public can delete spare parts"
ON public.spare_parts FOR DELETE
TO anon, authenticated
USING (true);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.purchase_orders TO anon, authenticated;
DROP POLICY IF EXISTS "Public can read purchase orders" ON public.purchase_orders;
CREATE POLICY "Public can read purchase orders"
ON public.purchase_orders FOR SELECT
TO anon, authenticated
USING (true);
DROP POLICY IF EXISTS "Public can create purchase orders" ON public.purchase_orders;
CREATE POLICY "Public can create purchase orders"
ON public.purchase_orders FOR INSERT
TO anon, authenticated
WITH CHECK (true);
DROP POLICY IF EXISTS "Public can update purchase orders" ON public.purchase_orders;
CREATE POLICY "Public can update purchase orders"
ON public.purchase_orders FOR UPDATE
TO anon, authenticated
USING (true)
WITH CHECK (true);
DROP POLICY IF EXISTS "Public can delete purchase orders" ON public.purchase_orders;
CREATE POLICY "Public can delete purchase orders"
ON public.purchase_orders FOR DELETE
TO anon, authenticated
USING (true);

GRANT SELECT ON public.purchase_requests TO anon, authenticated;
DROP POLICY IF EXISTS "Public can read purchase requests" ON public.purchase_requests;
CREATE POLICY "Public can read purchase requests"
ON public.purchase_requests FOR SELECT
TO anon, authenticated
USING (true);

GRANT SELECT ON public.v_inventory_summary TO anon, authenticated;
GRANT SELECT ON public.v_inventory_value_by_manufacturer TO anon, authenticated;
GRANT SELECT ON public.v_monthly_consumption TO anon, authenticated;
GRANT SELECT ON public.v_stock_by_criticality TO anon, authenticated;
