/*
# Harden Electrical Spare Parts access policies

1. Security correction
- Replace policies that queried `users` directly with `SECURITY DEFINER` helpers.
- This prevents recursive row-level security evaluation on the `users` table while keeping role checks server-enforced.

2. New functions
- `current_app_user_is_active()` returns whether the signed-in user is active.
- `current_app_user_has_role(text)` checks one role for the signed-in user.
- `current_app_user_has_any_role(text[])` checks a role allowlist for the signed-in user.
- All helpers use the authenticated session identity from `auth.uid()` and a fixed `public` search path.

3. Policy updates
- Recreate policies for `users`, `manufacturers`, `locations`, `spare_parts`, `purchase_requests`, and `notifications` using the protected helpers.
- Preserve the existing least-privilege role matrix.

4. Column security
- Explicitly revoke table-wide notification updates and permit only `is_read` updates for authenticated users.
- Keep user directory writes unavailable through normal authenticated table grants.
*/

CREATE OR REPLACE FUNCTION public.current_app_user_is_active()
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

CREATE OR REPLACE FUNCTION public.current_app_user_has_role(required_role text)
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

CREATE OR REPLACE FUNCTION public.current_app_user_has_any_role(required_roles text[])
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

REVOKE EXECUTE ON FUNCTION public.current_app_user_is_active() FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.current_app_user_has_role(text) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.current_app_user_has_any_role(text[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.current_app_user_is_active() TO authenticated;
GRANT EXECUTE ON FUNCTION public.current_app_user_has_role(text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.current_app_user_has_any_role(text[]) TO authenticated;

REVOKE UPDATE ON public.notifications FROM authenticated;
GRANT UPDATE (is_read) ON public.notifications TO authenticated;

DROP POLICY IF EXISTS "Active users can read user directory" ON public.users;
CREATE POLICY "Active users can read user directory" ON public.users FOR SELECT TO authenticated USING (public.current_app_user_is_active());
DROP POLICY IF EXISTS "Admins can create users" ON public.users;
CREATE POLICY "Admins can create users" ON public.users FOR INSERT TO authenticated WITH CHECK (public.current_app_user_has_role('admin'));
DROP POLICY IF EXISTS "Admins can update users" ON public.users;
CREATE POLICY "Admins can update users" ON public.users FOR UPDATE TO authenticated USING (public.current_app_user_has_role('admin')) WITH CHECK (public.current_app_user_has_role('admin'));
DROP POLICY IF EXISTS "Admins can delete users" ON public.users;
CREATE POLICY "Admins can delete users" ON public.users FOR DELETE TO authenticated USING (public.current_app_user_has_role('admin'));

DROP POLICY IF EXISTS "Active users can read manufacturers" ON public.manufacturers;
CREATE POLICY "Active users can read manufacturers" ON public.manufacturers FOR SELECT TO authenticated USING (public.current_app_user_is_active());
DROP POLICY IF EXISTS "Inventory managers can create manufacturers" ON public.manufacturers;
CREATE POLICY "Inventory managers can create manufacturers" ON public.manufacturers FOR INSERT TO authenticated WITH CHECK (public.current_app_user_has_any_role(ARRAY['admin', 'inventory_manager']));
DROP POLICY IF EXISTS "Inventory managers can update manufacturers" ON public.manufacturers;
CREATE POLICY "Inventory managers can update manufacturers" ON public.manufacturers FOR UPDATE TO authenticated USING (public.current_app_user_has_any_role(ARRAY['admin', 'inventory_manager'])) WITH CHECK (public.current_app_user_has_any_role(ARRAY['admin', 'inventory_manager']));
DROP POLICY IF EXISTS "Admins can delete manufacturers" ON public.manufacturers;
CREATE POLICY "Admins can delete manufacturers" ON public.manufacturers FOR DELETE TO authenticated USING (public.current_app_user_has_role('admin'));

DROP POLICY IF EXISTS "Active users can read locations" ON public.locations;
CREATE POLICY "Active users can read locations" ON public.locations FOR SELECT TO authenticated USING (public.current_app_user_is_active());
DROP POLICY IF EXISTS "Inventory managers can create locations" ON public.locations;
CREATE POLICY "Inventory managers can create locations" ON public.locations FOR INSERT TO authenticated WITH CHECK (public.current_app_user_has_any_role(ARRAY['admin', 'inventory_manager']));
DROP POLICY IF EXISTS "Inventory managers can update locations" ON public.locations;
CREATE POLICY "Inventory managers can update locations" ON public.locations FOR UPDATE TO authenticated USING (public.current_app_user_has_any_role(ARRAY['admin', 'inventory_manager'])) WITH CHECK (public.current_app_user_has_any_role(ARRAY['admin', 'inventory_manager']));
DROP POLICY IF EXISTS "Admins can delete locations" ON public.locations;
CREATE POLICY "Admins can delete locations" ON public.locations FOR DELETE TO authenticated USING (public.current_app_user_has_role('admin'));

DROP POLICY IF EXISTS "Active users can read spare parts" ON public.spare_parts;
CREATE POLICY "Active users can read spare parts" ON public.spare_parts FOR SELECT TO authenticated USING (public.current_app_user_is_active());
DROP POLICY IF EXISTS "Inventory managers can create spare parts" ON public.spare_parts;
CREATE POLICY "Inventory managers can create spare parts" ON public.spare_parts FOR INSERT TO authenticated WITH CHECK (public.current_app_user_has_any_role(ARRAY['admin', 'inventory_manager']));
DROP POLICY IF EXISTS "Inventory managers can update spare parts" ON public.spare_parts;
CREATE POLICY "Inventory managers can update spare parts" ON public.spare_parts FOR UPDATE TO authenticated USING (public.current_app_user_has_any_role(ARRAY['admin', 'inventory_manager'])) WITH CHECK (public.current_app_user_has_any_role(ARRAY['admin', 'inventory_manager']));
DROP POLICY IF EXISTS "Admins can delete spare parts" ON public.spare_parts;
CREATE POLICY "Admins can delete spare parts" ON public.spare_parts FOR DELETE TO authenticated USING (public.current_app_user_has_role('admin'));

DROP POLICY IF EXISTS "Active users can read purchase requests" ON public.purchase_requests;
CREATE POLICY "Active users can read purchase requests" ON public.purchase_requests FOR SELECT TO authenticated USING (public.current_app_user_is_active());
DROP POLICY IF EXISTS "Active users can create purchase requests" ON public.purchase_requests;
CREATE POLICY "Active users can create purchase requests" ON public.purchase_requests FOR INSERT TO authenticated WITH CHECK (requested_by = auth.uid() AND public.current_app_user_is_active());
DROP POLICY IF EXISTS "Purchasing users can update purchase requests" ON public.purchase_requests;
CREATE POLICY "Purchasing users can update purchase requests" ON public.purchase_requests FOR UPDATE TO authenticated USING (public.current_app_user_has_any_role(ARRAY['admin', 'purchasing', 'inventory_manager'])) WITH CHECK (public.current_app_user_has_any_role(ARRAY['admin', 'purchasing', 'inventory_manager']));
DROP POLICY IF EXISTS "Admins can delete purchase requests" ON public.purchase_requests;
CREATE POLICY "Admins can delete purchase requests" ON public.purchase_requests FOR DELETE TO authenticated USING (public.current_app_user_has_role('admin'));

DROP POLICY IF EXISTS "Users can read their notifications" ON public.notifications;
CREATE POLICY "Users can read their notifications" ON public.notifications FOR SELECT TO authenticated USING (user_id = auth.uid() OR public.current_app_user_has_role('admin'));
DROP POLICY IF EXISTS "Admins can create notifications" ON public.notifications;
CREATE POLICY "Admins can create notifications" ON public.notifications FOR INSERT TO authenticated WITH CHECK (public.current_app_user_has_role('admin'));
DROP POLICY IF EXISTS "Users can mark notifications read" ON public.notifications;
CREATE POLICY "Users can mark notifications read" ON public.notifications FOR UPDATE TO authenticated USING (user_id = auth.uid() OR public.current_app_user_has_role('admin')) WITH CHECK (user_id = auth.uid() OR public.current_app_user_has_role('admin'));
DROP POLICY IF EXISTS "Admins can delete notifications" ON public.notifications;
CREATE POLICY "Admins can delete notifications" ON public.notifications FOR DELETE TO authenticated USING (public.current_app_user_has_role('admin'));