/*
# Create Electrical Spare Parts Management schema

1. New Tables
- `users` stores application users, their display names, contact details, role, and active status.
- `manufacturers` stores normalized manufacturer names, stable codes, and countries.
- `locations` stores warehouse, rack, shelf, and bin coordinates. `bin_location` is unique so spare parts can reference an exact storage position.
- `spare_parts` stores the electrical inventory master record, SAP identifiers, bilingual descriptions, stock thresholds, criticality, location details, pricing, equipment references, and consumption history.
- `purchase_requests` stores requests for a specific spare part, including requester, approver, quantity, status, and required date.
- `notifications` stores bilingual user notifications and optional links to purchase requests.

2. Relationships
- `spare_parts.manufacturer` references `manufacturers.code`.
- `spare_parts.bin_location` references `locations.bin_location`.
- `purchase_requests.spare_part_id` references `spare_parts.id`.
- `purchase_requests.requested_by` and `purchase_requests.approved_by` reference `users.id`.
- `notifications.user_id` references `users.id`.
- `notifications.purchase_request_id` references `purchase_requests.id`.

3. Performance and integrity
- Add indexes for SAP material number, part number, manufacturer, machine code, equipment number, criticality, stock level, location, purchase request status, notification recipient, and timestamps.
- Add validation checks for quantities, prices, consumption, roles, criticality, request status, and notification type.
- Add an update timestamp trigger to all mutable business tables.
- No seed or sample rows are inserted.

4. Security
- Enable row-level security on every new table.
- New internal tables are reachable by authenticated sessions only; anonymous browser access is not granted.
- Active users can read operational data. Inventory and purchasing mutations are restricted by the role stored in `users.role`.
- User role, active status, and audit timestamps are not client-writable through normal authenticated table grants.
- Notifications are scoped to the recipient, while administrative roles may manage them.
- The current application has no sign-in screen, so these tables remain protected until the authentication and role-management flow is implemented.

5. Operational notes
- `spare_parts.manufacturer`, `warehouse`, `rack`, `shelf`, and `bin_location` are retained as requested searchable catalog fields. The manufacturer code and bin location also carry the normalized foreign-key relationships.
- `users` is an application directory table and does not create or modify Supabase Auth accounts.
*/

CREATE TABLE IF NOT EXISTS public.users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text NOT NULL UNIQUE,
  full_name_en text NOT NULL,
  full_name_ar text,
  phone text,
  role text NOT NULL DEFAULT 'viewer' CHECK (role IN ('admin', 'inventory_manager', 'purchasing', 'viewer')),
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.manufacturers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text NOT NULL UNIQUE,
  name text NOT NULL,
  country text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.locations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  warehouse text NOT NULL,
  rack text NOT NULL,
  shelf text NOT NULL,
  bin_location text NOT NULL UNIQUE,
  description text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT locations_coordinate_key UNIQUE (warehouse, rack, shelf, bin_location)
);

CREATE TABLE IF NOT EXISTS public.spare_parts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  sap_material_number text NOT NULL UNIQUE,
  part_number text NOT NULL UNIQUE,
  part_name_en text NOT NULL,
  description_ar text,
  manufacturer text NOT NULL REFERENCES public.manufacturers(code) ON UPDATE CASCADE ON DELETE RESTRICT,
  quantity integer NOT NULL DEFAULT 0 CHECK (quantity >= 0),
  minimum_stock integer NOT NULL DEFAULT 0 CHECK (minimum_stock >= 0),
  criticality text NOT NULL DEFAULT 'normal' CHECK (criticality IN ('low', 'normal', 'high', 'critical')),
  warehouse text NOT NULL,
  rack text NOT NULL,
  shelf text NOT NULL,
  bin_location text NOT NULL REFERENCES public.locations(bin_location) ON UPDATE CASCADE ON DELETE RESTRICT,
  unit_price_usd numeric(14, 2) NOT NULL DEFAULT 0 CHECK (unit_price_usd >= 0),
  unit_price_yer numeric(14, 2) NOT NULL DEFAULT 0 CHECK (unit_price_yer >= 0),
  image_url text,
  machine_code text,
  equipment_number text,
  three_year_average_consumption numeric(14, 2) NOT NULL DEFAULT 0 CHECK (three_year_average_consumption >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.purchase_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  request_number text NOT NULL UNIQUE,
  spare_part_id uuid NOT NULL REFERENCES public.spare_parts(id) ON UPDATE CASCADE ON DELETE RESTRICT,
  requested_by uuid NOT NULL REFERENCES public.users(id) ON UPDATE CASCADE ON DELETE RESTRICT,
  approved_by uuid REFERENCES public.users(id) ON UPDATE CASCADE ON DELETE SET NULL,
  requested_quantity integer NOT NULL CHECK (requested_quantity > 0),
  required_by date,
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'submitted', 'approved', 'ordered', 'received', 'rejected', 'cancelled')),
  justification text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.users(id) ON UPDATE CASCADE ON DELETE CASCADE,
  purchase_request_id uuid REFERENCES public.purchase_requests(id) ON UPDATE CASCADE ON DELETE SET NULL,
  title_en text NOT NULL,
  title_ar text,
  message_en text NOT NULL,
  message_ar text,
  notification_type text NOT NULL DEFAULT 'info' CHECK (notification_type IN ('info', 'warning', 'critical', 'success')),
  is_read boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS users_role_active_idx ON public.users (role, is_active);
CREATE INDEX IF NOT EXISTS manufacturers_name_idx ON public.manufacturers (name);
CREATE INDEX IF NOT EXISTS locations_warehouse_coordinate_idx ON public.locations (warehouse, rack, shelf);
CREATE INDEX IF NOT EXISTS spare_parts_sap_material_number_idx ON public.spare_parts (sap_material_number);
CREATE INDEX IF NOT EXISTS spare_parts_part_number_idx ON public.spare_parts (part_number);
CREATE INDEX IF NOT EXISTS spare_parts_manufacturer_idx ON public.spare_parts (manufacturer);
CREATE INDEX IF NOT EXISTS spare_parts_machine_code_idx ON public.spare_parts (machine_code);
CREATE INDEX IF NOT EXISTS spare_parts_equipment_number_idx ON public.spare_parts (equipment_number);
CREATE INDEX IF NOT EXISTS spare_parts_criticality_stock_idx ON public.spare_parts (criticality, quantity, minimum_stock);
CREATE INDEX IF NOT EXISTS spare_parts_location_idx ON public.spare_parts (warehouse, rack, shelf, bin_location);
CREATE INDEX IF NOT EXISTS purchase_requests_part_status_idx ON public.purchase_requests (spare_part_id, status);
CREATE INDEX IF NOT EXISTS purchase_requests_requester_idx ON public.purchase_requests (requested_by, created_at DESC);
CREATE INDEX IF NOT EXISTS notifications_user_read_idx ON public.notifications (user_id, is_read, created_at DESC);

CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS users_set_updated_at ON public.users;
CREATE TRIGGER users_set_updated_at BEFORE UPDATE ON public.users FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
DROP TRIGGER IF EXISTS manufacturers_set_updated_at ON public.manufacturers;
CREATE TRIGGER manufacturers_set_updated_at BEFORE UPDATE ON public.manufacturers FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
DROP TRIGGER IF EXISTS locations_set_updated_at ON public.locations;
CREATE TRIGGER locations_set_updated_at BEFORE UPDATE ON public.locations FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
DROP TRIGGER IF EXISTS spare_parts_set_updated_at ON public.spare_parts;
CREATE TRIGGER spare_parts_set_updated_at BEFORE UPDATE ON public.spare_parts FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
DROP TRIGGER IF EXISTS purchase_requests_set_updated_at ON public.purchase_requests;
CREATE TRIGGER purchase_requests_set_updated_at BEFORE UPDATE ON public.purchase_requests FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.manufacturers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.locations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.spare_parts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.purchase_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.users, public.manufacturers, public.locations, public.spare_parts, public.purchase_requests, public.notifications FROM anon;
GRANT SELECT ON public.users, public.manufacturers, public.locations, public.spare_parts, public.purchase_requests, public.notifications TO authenticated;
GRANT INSERT, UPDATE, DELETE ON public.manufacturers, public.locations, public.spare_parts TO authenticated;
GRANT INSERT, UPDATE, DELETE ON public.purchase_requests TO authenticated;
GRANT UPDATE (is_read) ON public.notifications TO authenticated;
REVOKE INSERT, UPDATE, DELETE ON public.users FROM authenticated;
REVOKE INSERT, DELETE ON public.notifications FROM authenticated;
REVOKE EXECUTE ON FUNCTION public.set_updated_at() FROM PUBLIC, anon, authenticated;

DROP POLICY IF EXISTS "Active users can read user directory" ON public.users;
CREATE POLICY "Active users can read user directory" ON public.users FOR SELECT TO authenticated USING (EXISTS (SELECT 1 FROM public.users viewer WHERE viewer.id = auth.uid() AND viewer.is_active = true));
DROP POLICY IF EXISTS "Admins can create users" ON public.users;
CREATE POLICY "Admins can create users" ON public.users FOR INSERT TO authenticated WITH CHECK (EXISTS (SELECT 1 FROM public.users admin_user WHERE admin_user.id = auth.uid() AND admin_user.is_active = true AND admin_user.role = 'admin'));
DROP POLICY IF EXISTS "Admins can update users" ON public.users;
CREATE POLICY "Admins can update users" ON public.users FOR UPDATE TO authenticated USING (EXISTS (SELECT 1 FROM public.users admin_user WHERE admin_user.id = auth.uid() AND admin_user.is_active = true AND admin_user.role = 'admin')) WITH CHECK (EXISTS (SELECT 1 FROM public.users admin_user WHERE admin_user.id = auth.uid() AND admin_user.is_active = true AND admin_user.role = 'admin'));
DROP POLICY IF EXISTS "Admins can delete users" ON public.users;
CREATE POLICY "Admins can delete users" ON public.users FOR DELETE TO authenticated USING (EXISTS (SELECT 1 FROM public.users admin_user WHERE admin_user.id = auth.uid() AND admin_user.is_active = true AND admin_user.role = 'admin'));

DROP POLICY IF EXISTS "Active users can read manufacturers" ON public.manufacturers;
CREATE POLICY "Active users can read manufacturers" ON public.manufacturers FOR SELECT TO authenticated USING (EXISTS (SELECT 1 FROM public.users viewer WHERE viewer.id = auth.uid() AND viewer.is_active = true));
DROP POLICY IF EXISTS "Inventory managers can create manufacturers" ON public.manufacturers;
CREATE POLICY "Inventory managers can create manufacturers" ON public.manufacturers FOR INSERT TO authenticated WITH CHECK (EXISTS (SELECT 1 FROM public.users actor WHERE actor.id = auth.uid() AND actor.is_active = true AND actor.role IN ('admin', 'inventory_manager')));
DROP POLICY IF EXISTS "Inventory managers can update manufacturers" ON public.manufacturers;
CREATE POLICY "Inventory managers can update manufacturers" ON public.manufacturers FOR UPDATE TO authenticated USING (EXISTS (SELECT 1 FROM public.users actor WHERE actor.id = auth.uid() AND actor.is_active = true AND actor.role IN ('admin', 'inventory_manager'))) WITH CHECK (EXISTS (SELECT 1 FROM public.users actor WHERE actor.id = auth.uid() AND actor.is_active = true AND actor.role IN ('admin', 'inventory_manager')));
DROP POLICY IF EXISTS "Admins can delete manufacturers" ON public.manufacturers;
CREATE POLICY "Admins can delete manufacturers" ON public.manufacturers FOR DELETE TO authenticated USING (EXISTS (SELECT 1 FROM public.users actor WHERE actor.id = auth.uid() AND actor.is_active = true AND actor.role = 'admin'));

DROP POLICY IF EXISTS "Active users can read locations" ON public.locations;
CREATE POLICY "Active users can read locations" ON public.locations FOR SELECT TO authenticated USING (EXISTS (SELECT 1 FROM public.users viewer WHERE viewer.id = auth.uid() AND viewer.is_active = true));
DROP POLICY IF EXISTS "Inventory managers can create locations" ON public.locations;
CREATE POLICY "Inventory managers can create locations" ON public.locations FOR INSERT TO authenticated WITH CHECK (EXISTS (SELECT 1 FROM public.users actor WHERE actor.id = auth.uid() AND actor.is_active = true AND actor.role IN ('admin', 'inventory_manager')));
DROP POLICY IF EXISTS "Inventory managers can update locations" ON public.locations;
CREATE POLICY "Inventory managers can update locations" ON public.locations FOR UPDATE TO authenticated USING (EXISTS (SELECT 1 FROM public.users actor WHERE actor.id = auth.uid() AND actor.is_active = true AND actor.role IN ('admin', 'inventory_manager'))) WITH CHECK (EXISTS (SELECT 1 FROM public.users actor WHERE actor.id = auth.uid() AND actor.is_active = true AND actor.role IN ('admin', 'inventory_manager')));
DROP POLICY IF EXISTS "Admins can delete locations" ON public.locations;
CREATE POLICY "Admins can delete locations" ON public.locations FOR DELETE TO authenticated USING (EXISTS (SELECT 1 FROM public.users actor WHERE actor.id = auth.uid() AND actor.is_active = true AND actor.role = 'admin'));

DROP POLICY IF EXISTS "Active users can read spare parts" ON public.spare_parts;
CREATE POLICY "Active users can read spare parts" ON public.spare_parts FOR SELECT TO authenticated USING (EXISTS (SELECT 1 FROM public.users viewer WHERE viewer.id = auth.uid() AND viewer.is_active = true));
DROP POLICY IF EXISTS "Inventory managers can create spare parts" ON public.spare_parts;
CREATE POLICY "Inventory managers can create spare parts" ON public.spare_parts FOR INSERT TO authenticated WITH CHECK (EXISTS (SELECT 1 FROM public.users actor WHERE actor.id = auth.uid() AND actor.is_active = true AND actor.role IN ('admin', 'inventory_manager')));
DROP POLICY IF EXISTS "Inventory managers can update spare parts" ON public.spare_parts;
CREATE POLICY "Inventory managers can update spare parts" ON public.spare_parts FOR UPDATE TO authenticated USING (EXISTS (SELECT 1 FROM public.users actor WHERE actor.id = auth.uid() AND actor.is_active = true AND actor.role IN ('admin', 'inventory_manager'))) WITH CHECK (EXISTS (SELECT 1 FROM public.users actor WHERE actor.id = auth.uid() AND actor.is_active = true AND actor.role IN ('admin', 'inventory_manager')));
DROP POLICY IF EXISTS "Admins can delete spare parts" ON public.spare_parts;
CREATE POLICY "Admins can delete spare parts" ON public.spare_parts FOR DELETE TO authenticated USING (EXISTS (SELECT 1 FROM public.users actor WHERE actor.id = auth.uid() AND actor.is_active = true AND actor.role = 'admin'));

DROP POLICY IF EXISTS "Active users can read purchase requests" ON public.purchase_requests;
CREATE POLICY "Active users can read purchase requests" ON public.purchase_requests FOR SELECT TO authenticated USING (EXISTS (SELECT 1 FROM public.users viewer WHERE viewer.id = auth.uid() AND viewer.is_active = true));
DROP POLICY IF EXISTS "Active users can create purchase requests" ON public.purchase_requests;
CREATE POLICY "Active users can create purchase requests" ON public.purchase_requests FOR INSERT TO authenticated WITH CHECK (requested_by = auth.uid() AND EXISTS (SELECT 1 FROM public.users actor WHERE actor.id = auth.uid() AND actor.is_active = true));
DROP POLICY IF EXISTS "Purchasing users can update purchase requests" ON public.purchase_requests;
CREATE POLICY "Purchasing users can update purchase requests" ON public.purchase_requests FOR UPDATE TO authenticated USING (EXISTS (SELECT 1 FROM public.users actor WHERE actor.id = auth.uid() AND actor.is_active = true AND actor.role IN ('admin', 'purchasing', 'inventory_manager'))) WITH CHECK (EXISTS (SELECT 1 FROM public.users actor WHERE actor.id = auth.uid() AND actor.is_active = true AND actor.role IN ('admin', 'purchasing', 'inventory_manager')));
DROP POLICY IF EXISTS "Admins can delete purchase requests" ON public.purchase_requests;
CREATE POLICY "Admins can delete purchase requests" ON public.purchase_requests FOR DELETE TO authenticated USING (EXISTS (SELECT 1 FROM public.users actor WHERE actor.id = auth.uid() AND actor.is_active = true AND actor.role = 'admin'));

DROP POLICY IF EXISTS "Users can read their notifications" ON public.notifications;
CREATE POLICY "Users can read their notifications" ON public.notifications FOR SELECT TO authenticated USING (user_id = auth.uid() OR EXISTS (SELECT 1 FROM public.users actor WHERE actor.id = auth.uid() AND actor.is_active = true AND actor.role = 'admin'));
DROP POLICY IF EXISTS "Admins can create notifications" ON public.notifications;
CREATE POLICY "Admins can create notifications" ON public.notifications FOR INSERT TO authenticated WITH CHECK (EXISTS (SELECT 1 FROM public.users actor WHERE actor.id = auth.uid() AND actor.is_active = true AND actor.role = 'admin'));
DROP POLICY IF EXISTS "Users can mark notifications read" ON public.notifications;
CREATE POLICY "Users can mark notifications read" ON public.notifications FOR UPDATE TO authenticated USING (user_id = auth.uid() OR EXISTS (SELECT 1 FROM public.users actor WHERE actor.id = auth.uid() AND actor.is_active = true AND actor.role = 'admin')) WITH CHECK (user_id = auth.uid() OR EXISTS (SELECT 1 FROM public.users actor WHERE actor.id = auth.uid() AND actor.is_active = true AND actor.role = 'admin'));
DROP POLICY IF EXISTS "Admins can delete notifications" ON public.notifications;
CREATE POLICY "Admins can delete notifications" ON public.notifications FOR DELETE TO authenticated USING (EXISTS (SELECT 1 FROM public.users actor WHERE actor.id = auth.uid() AND actor.is_active = true AND actor.role = 'admin'));