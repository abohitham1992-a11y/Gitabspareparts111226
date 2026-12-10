/*
# Move role helpers behind the API and complete indexes

1. Security hardening
- Move role-checking SECURITY DEFINER helpers from the exposed `public` schema to a private schema.
- Keep them callable by policies for authenticated sessions, but remove their public Data API RPC surface.
- Repoint all row-level policies to the private helpers.

2. Performance
- Add covering indexes for the remaining foreign keys on notifications, purchase requests, and spare parts.
- Wrap direct `auth.uid()` policy calls in a statement-level select to avoid per-row session lookup work.

3. Data safety
- No tables, columns, or records are removed or changed.
*/

DROP POLICY IF EXISTS "Active users can read user directory" ON public.users;
DROP POLICY IF EXISTS "Admins can create users" ON public.users;
DROP POLICY IF EXISTS "Admins can update users" ON public.users;
DROP POLICY IF EXISTS "Admins can delete users" ON public.users;
DROP POLICY IF EXISTS "Active users can read manufacturers" ON public.manufacturers;
DROP POLICY IF EXISTS "Inventory managers can create manufacturers" ON public.manufacturers;
DROP POLICY IF EXISTS "Inventory managers can update manufacturers" ON public.manufacturers;
DROP POLICY IF EXISTS "Admins can delete manufacturers" ON public.manufacturers;
DROP POLICY IF EXISTS "Active users can read locations" ON public.locations;
DROP POLICY IF EXISTS "Inventory managers can create locations" ON public.locations;
DROP POLICY IF EXISTS "Inventory managers can update locations" ON public.locations;
DROP POLICY IF EXISTS "Admins can delete locations" ON public.locations;
DROP POLICY IF EXISTS "Active users can read spare parts" ON public.spare_parts;
DROP POLICY IF EXISTS "Inventory managers can create spare parts" ON public.spare_parts;
DROP POLICY IF EXISTS "Inventory managers can update spare parts" ON public.spare_parts;
DROP POLICY IF EXISTS "Admins can delete spare parts" ON public.spare_parts;
DROP POLICY IF EXISTS "Active users can read purchase requests" ON public.purchase_requests;
DROP POLICY IF EXISTS "Active users can create purchase requests" ON public.purchase_requests;
DROP POLICY IF EXISTS "Purchasing users can update purchase requests" ON public.purchase_requests;
DROP POLICY IF EXISTS "Admins can delete purchase requests" ON public.purchase_requests;
DROP POLICY IF EXISTS "Users can read their notifications" ON public.notifications;
DROP POLICY IF EXISTS "Admins can create notifications" ON public.notifications;
DROP POLICY IF EXISTS "Users can mark notifications read" ON public.notifications;
DROP POLICY IF EXISTS "Admins can delete notifications" ON public.notifications;

CREATE SCHEMA IF NOT EXISTS private;

CREATE OR REPLACE FUNCTION private.current_app_user_is_active()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.users
    WHERE id = auth.uid() AND is_active = true
  );
$$;

CREATE OR REPLACE FUNCTION private.current_app_user_has_role(required_role text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.users
    WHERE id = auth.uid() AND is_active = true AND role = required_role
  );
$$;

CREATE OR REPLACE FUNCTION private.current_app_user_has_any_role(required_roles text[])
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.users
    WHERE id = auth.uid() AND is_active = true AND role = ANY(required_roles)
  );
$$;

REVOKE ALL ON SCHEMA private FROM PUBLIC;
GRANT USAGE ON SCHEMA private TO authenticated;
REVOKE ALL ON FUNCTION private.current_app_user_is_active() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION private.current_app_user_has_role(text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION private.current_app_user_has_any_role(text[]) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION private.current_app_user_is_active() TO authenticated;
GRANT EXECUTE ON FUNCTION private.current_app_user_has_role(text) TO authenticated;
GRANT EXECUTE ON FUNCTION private.current_app_user_has_any_role(text[]) TO authenticated;

DROP FUNCTION IF EXISTS public.current_app_user_is_active();
DROP FUNCTION IF EXISTS public.current_app_user_has_role(text);
DROP FUNCTION IF EXISTS public.current_app_user_has_any_role(text[]);

CREATE INDEX IF NOT EXISTS notifications_purchase_request_idx ON public.notifications (purchase_request_id);
CREATE INDEX IF NOT EXISTS purchase_requests_approved_by_idx ON public.purchase_requests (approved_by);
CREATE INDEX IF NOT EXISTS spare_parts_bin_location_idx ON public.spare_parts (bin_location);

CREATE POLICY "Active users can read user directory" ON public.users FOR SELECT TO authenticated USING (private.current_app_user_is_active());
CREATE POLICY "Admins can create users" ON public.users FOR INSERT TO authenticated WITH CHECK (private.current_app_user_has_role('admin'));
CREATE POLICY "Admins can update users" ON public.users FOR UPDATE TO authenticated USING (private.current_app_user_has_role('admin')) WITH CHECK (private.current_app_user_has_role('admin'));
CREATE POLICY "Admins can delete users" ON public.users FOR DELETE TO authenticated USING (private.current_app_user_has_role('admin'));

CREATE POLICY "Active users can read manufacturers" ON public.manufacturers FOR SELECT TO authenticated USING (private.current_app_user_is_active());
CREATE POLICY "Inventory managers can create manufacturers" ON public.manufacturers FOR INSERT TO authenticated WITH CHECK (private.current_app_user_has_any_role(ARRAY['admin', 'inventory_manager']));
CREATE POLICY "Inventory managers can update manufacturers" ON public.manufacturers FOR UPDATE TO authenticated USING (private.current_app_user_has_any_role(ARRAY['admin', 'inventory_manager'])) WITH CHECK (private.current_app_user_has_any_role(ARRAY['admin', 'inventory_manager']));
CREATE POLICY "Admins can delete manufacturers" ON public.manufacturers FOR DELETE TO authenticated USING (private.current_app_user_has_role('admin'));

CREATE POLICY "Active users can read locations" ON public.locations FOR SELECT TO authenticated USING (private.current_app_user_is_active());
CREATE POLICY "Inventory managers can create locations" ON public.locations FOR INSERT TO authenticated WITH CHECK (private.current_app_user_has_any_role(ARRAY['admin', 'inventory_manager']));
CREATE POLICY "Inventory managers can update locations" ON public.locations FOR UPDATE TO authenticated USING (private.current_app_user_has_any_role(ARRAY['admin', 'inventory_manager'])) WITH CHECK (private.current_app_user_has_any_role(ARRAY['admin', 'inventory_manager']));
CREATE POLICY "Admins can delete locations" ON public.locations FOR DELETE TO authenticated USING (private.current_app_user_has_role('admin'));

CREATE POLICY "Active users can read spare parts" ON public.spare_parts FOR SELECT TO authenticated USING (private.current_app_user_is_active());
CREATE POLICY "Inventory managers can create spare parts" ON public.spare_parts FOR INSERT TO authenticated WITH CHECK (private.current_app_user_has_any_role(ARRAY['admin', 'inventory_manager']));
CREATE POLICY "Inventory managers can update spare parts" ON public.spare_parts FOR UPDATE TO authenticated USING (private.current_app_user_has_any_role(ARRAY['admin', 'inventory_manager'])) WITH CHECK (private.current_app_user_has_any_role(ARRAY['admin', 'inventory_manager']));
CREATE POLICY "Admins can delete spare parts" ON public.spare_parts FOR DELETE TO authenticated USING (private.current_app_user_has_role('admin'));

CREATE POLICY "Active users can read purchase requests" ON public.purchase_requests FOR SELECT TO authenticated USING (private.current_app_user_is_active());
CREATE POLICY "Active users can create purchase requests" ON public.purchase_requests FOR INSERT TO authenticated WITH CHECK (requested_by = (SELECT auth.uid()) AND private.current_app_user_is_active());
CREATE POLICY "Purchasing users can update purchase requests" ON public.purchase_requests FOR UPDATE TO authenticated USING (private.current_app_user_has_any_role(ARRAY['admin', 'purchasing', 'inventory_manager'])) WITH CHECK (private.current_app_user_has_any_role(ARRAY['admin', 'purchasing', 'inventory_manager']));
CREATE POLICY "Admins can delete purchase requests" ON public.purchase_requests FOR DELETE TO authenticated USING (private.current_app_user_has_role('admin'));

CREATE POLICY "Users can read their notifications" ON public.notifications FOR SELECT TO authenticated USING (user_id = (SELECT auth.uid()) OR private.current_app_user_has_role('admin'));
CREATE POLICY "Admins can create notifications" ON public.notifications FOR INSERT TO authenticated WITH CHECK (private.current_app_user_has_role('admin'));
CREATE POLICY "Users can mark notifications read" ON public.notifications FOR UPDATE TO authenticated USING (user_id = (SELECT auth.uid()) OR private.current_app_user_has_role('admin')) WITH CHECK (user_id = (SELECT auth.uid()) OR private.current_app_user_has_role('admin'));
CREATE POLICY "Admins can delete notifications" ON public.notifications FOR DELETE TO authenticated USING (private.current_app_user_has_role('admin'));