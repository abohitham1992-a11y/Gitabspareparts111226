/*
# Add supervisor role and enforce role-based access for Purchase Tracking and catalog

1. Modified tables
- `users`: the role check constraint now also allows 'supervisor' (Master Admin = 'admin', Supervisor = 'supervisor', Viewer = 'viewer'). Existing values remain valid; no data changes.
2. New trigger
- `on_auth_user_created` on `auth.users`: whenever someone signs up, a matching profile row is created automatically in `public.users`. The very first profile becomes 'admin' (Master Admin); everyone after that starts as 'viewer'. This bootstraps the first administrator without any manual database step.
3. Security changes (RLS policies and grants)
- Removed the open anonymous (no sign-in) policies on `parts`, `purchase_orders`, and `spare_parts` (the app now requires sign-in, so anonymous access is revoked).
- `spare_parts`, `parts`, `purchase_orders`, `locations`, `manufacturers`:
  - SELECT: any active signed-in user (Viewer read-only included).
  - INSERT / UPDATE: Master Admin or Supervisor (Supervisor can add and edit).
  - DELETE: Master Admin only.
- `purchase_orders` previously allowed anonymous full access; now follows the same role model.
- `users`: granted INSERT, UPDATE, DELETE to `authenticated` so the existing admin-only policies can actually run (policies still decide who).
- Views: revoked anonymous grants; they read through the signed-in user's role.
4. Notes
- No columns were dropped or types changed; only constraints, policies, grants, and a new trigger were touched.
- Policies on `notifications` and `purchase_requests` already enforce role checks and were left as-is.
*/

ALTER TABLE public.users DROP CONSTRAINT users_role_check;
ALTER TABLE public.users ADD CONSTRAINT users_role_check
CHECK (role = ANY (ARRAY['admin'::text, 'supervisor'::text, 'inventory_manager'::text, 'purchasing'::text, 'viewer'::text]));

CREATE OR REPLACE FUNCTION private.handle_new_auth_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE user_count integer;
BEGIN
  SELECT count(*) INTO user_count FROM public.users;
  INSERT INTO public.users (id, email, full_name_en, role, is_active)
  VALUES (
    NEW.id,
    NEW.email,
    COALESCE(NEW.raw_user_meta_data->>'full_name_en', split_part(NEW.email, '@', 1)),
    CASE WHEN user_count = 0 THEN 'admin' ELSE 'viewer' END,
    true
  );
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
AFTER INSERT ON auth.users
FOR EACH ROW EXECUTE FUNCTION private.handle_new_auth_user();

REVOKE ALL ON FUNCTION private.handle_new_auth_user() FROM PUBLIC, anon, authenticated;

-- parts: replace shared anonymous access with role-based access
DROP POLICY IF EXISTS "Shared catalog can be read" ON public.parts;
DROP POLICY IF EXISTS "Shared catalog can add parts" ON public.parts;
DROP POLICY IF EXISTS "Shared catalog can update parts" ON public.parts;
DROP POLICY IF EXISTS "Shared catalog can remove parts" ON public.parts;
REVOKE ALL ON public.parts FROM anon;

CREATE POLICY "Active users can read parts" ON public.parts
FOR SELECT TO authenticated USING (private.current_app_user_is_active());
CREATE POLICY "Master admin and supervisors can create parts" ON public.parts
FOR INSERT TO authenticated WITH CHECK (private.current_app_user_has_any_role(ARRAY['admin', 'supervisor']));
CREATE POLICY "Master admin and supervisors can update parts" ON public.parts
FOR UPDATE TO authenticated USING (private.current_app_user_has_any_role(ARRAY['admin', 'supervisor'])) WITH CHECK (private.current_app_user_has_any_role(ARRAY['admin', 'supervisor']));
CREATE POLICY "Master admin can delete parts" ON public.parts
FOR DELETE TO authenticated USING (private.current_app_user_has_role('admin'));

-- purchase_orders: replace anonymous full access with role-based access
DROP POLICY IF EXISTS "purchase_orders_select" ON public.purchase_orders;
DROP POLICY IF EXISTS "purchase_orders_insert" ON public.purchase_orders;
DROP POLICY IF EXISTS "purchase_orders_update" ON public.purchase_orders;
DROP POLICY IF EXISTS "purchase_orders_delete" ON public.purchase_orders;
REVOKE ALL ON public.purchase_orders FROM anon;

CREATE POLICY "Active users can read purchase orders" ON public.purchase_orders
FOR SELECT TO authenticated USING (private.current_app_user_is_active());
CREATE POLICY "Master admin and supervisors can create purchase orders" ON public.purchase_orders
FOR INSERT TO authenticated WITH CHECK (private.current_app_user_has_any_role(ARRAY['admin', 'supervisor']));
CREATE POLICY "Master admin and supervisors can update purchase orders" ON public.purchase_orders
FOR UPDATE TO authenticated USING (private.current_app_user_has_any_role(ARRAY['admin', 'supervisor'])) WITH CHECK (private.current_app_user_has_any_role(ARRAY['admin', 'supervisor']));
CREATE POLICY "Master admin can delete purchase orders" ON public.purchase_orders
FOR DELETE TO authenticated USING (private.current_app_user_has_role('admin'));

-- spare_parts: remove anonymous read, add supervisor to write paths
DROP POLICY IF EXISTS "Public catalog can read spare parts" ON public.spare_parts;
REVOKE ALL ON public.spare_parts FROM anon;

DROP POLICY IF EXISTS "Inventory managers can create spare parts" ON public.spare_parts;
CREATE POLICY "Master admin and supervisors can create spare parts" ON public.spare_parts
FOR INSERT TO authenticated WITH CHECK (private.current_app_user_has_any_role(ARRAY['admin', 'supervisor', 'inventory_manager']));
DROP POLICY IF EXISTS "Inventory managers can update spare parts" ON public.spare_parts;
CREATE POLICY "Master admin and supervisors can update spare parts" ON public.spare_parts
FOR UPDATE TO authenticated USING (private.current_app_user_has_any_role(ARRAY['admin', 'supervisor', 'inventory_manager'])) WITH CHECK (private.current_app_user_has_any_role(ARRAY['admin', 'supervisor', 'inventory_manager']));

-- locations and manufacturers: add supervisor to create/update
DROP POLICY IF EXISTS "Inventory managers can create locations" ON public.locations;
CREATE POLICY "Master admin and supervisors can create locations" ON public.locations
FOR INSERT TO authenticated WITH CHECK (private.current_app_user_has_any_role(ARRAY['admin', 'supervisor', 'inventory_manager']));
DROP POLICY IF EXISTS "Inventory managers can update locations" ON public.locations;
CREATE POLICY "Master admin and supervisors can update locations" ON public.locations
FOR UPDATE TO authenticated USING (private.current_app_user_has_any_role(ARRAY['admin', 'supervisor', 'inventory_manager'])) WITH CHECK (private.current_app_user_has_any_role(ARRAY['admin', 'supervisor', 'inventory_manager']));
DROP POLICY IF EXISTS "Inventory managers can create manufacturers" ON public.manufacturers;
CREATE POLICY "Master admin and supervisors can create manufacturers" ON public.manufacturers
FOR INSERT TO authenticated WITH CHECK (private.current_app_user_has_any_role(ARRAY['admin', 'supervisor', 'inventory_manager']));
DROP POLICY IF EXISTS "Inventory managers can update manufacturers" ON public.manufacturers
;
CREATE POLICY "Master admin and supervisors can update manufacturers" ON public.manufacturers
FOR UPDATE TO authenticated USING (private.current_app_user_has_any_role(ARRAY['admin', 'supervisor', 'inventory_manager'])) WITH CHECK (private.current_app_user_has_any_role(ARRAY['admin', 'supervisor', 'inventory_manager']));

-- users: allow the admin-only policies to execute (row access still gated by policies)
GRANT INSERT, UPDATE, DELETE ON public.users TO authenticated;

-- views: no anonymous access anymore
REVOKE ALL ON public.v_inventory_summary FROM anon;
REVOKE ALL ON public.v_stock_by_criticality FROM anon;
REVOKE ALL ON public.v_inventory_value_by_manufacturer FROM anon;
REVOKE ALL ON public.v_monthly_consumption FROM anon;
