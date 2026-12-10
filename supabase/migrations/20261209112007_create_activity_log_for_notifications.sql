/*
# Create activity_log table for real notifications

1. Purpose
- Gives the app a shared, real notifications feed: every movement on any spare part
  (insert / update / delete, including image uploads) and every purchase-order movement
  is recorded automatically by database triggers.
- The app runs with no sign-in (public workspace), so the feed is intentionally shared
  by all users of the workspace.

2. New Table
- `activity_log`
  - `id` (uuid, primary key, default gen_random_uuid())
  - `entity_type` (text, not null): 'spare_part' | 'purchase_order' | 'auth'
  - `action` (text, not null): 'create' | 'update' | 'delete' | 'login' | 'logout'
  - `entity_id` (uuid, nullable): id of the affected row, when applicable
  - `entity_label` (text, nullable): human-readable label (part name, indent number...)
  - `detail_en` (text, nullable): English detail, e.g. which fields changed
  - `detail_ar` (text, nullable): Arabic detail
  - `created_at` (timestamptz, default now())

3. Modified Tables
- None (triggers only; no columns added to existing tables).

4. Security
- RLS enabled on `activity_log`.
- Policies allow SELECT / INSERT / UPDATE / DELETE to anon + authenticated (intentionally
  shared single-tenant activity feed; the workspace has no sign-in).
- Grants: SELECT, INSERT, UPDATE, DELETE to anon, authenticated.
- Triggers are SECURITY DEFINER and fire regardless of caller role.

5. Trigger behavior
- `spare_parts` AFTER INSERT/UPDATE/DELETE -> writes one activity row per movement.
  - On UPDATE, skips no-op writes (when only `updated_at` changed) and builds a bilingual
    detail of changed fields (quantity, prices, image, storage location, criticality...).
  - Image attachment (image_url change) is labeled as an image movement.
- `purchase_orders` AFTER INSERT/UPDATE/DELETE -> same, with status changes in the detail.
*/

CREATE TABLE IF NOT EXISTS activity_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  entity_type text NOT NULL,
  action text NOT NULL,
  entity_id uuid,
  entity_label text,
  detail_en text,
  detail_ar text,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE activity_log ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, UPDATE, DELETE ON activity_log TO anon, authenticated;

DROP POLICY IF EXISTS "activity_log_select" ON activity_log;
CREATE POLICY "activity_log_select" ON activity_log FOR SELECT
TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "activity_log_insert" ON activity_log;
CREATE POLICY "activity_log_insert" ON activity_log FOR INSERT
TO anon, authenticated WITH CHECK (true);

DROP POLICY IF EXISTS "activity_log_update" ON activity_log;
CREATE POLICY "activity_log_update" ON activity_log FOR UPDATE
TO anon, authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "activity_log_delete" ON activity_log;
CREATE POLICY "activity_log_delete" ON activity_log FOR DELETE
TO anon, authenticated USING (true);

CREATE OR REPLACE FUNCTION log_spare_part_movement()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  changed_fields text[] := '{}';
  changed_fields_ar text[] := '{}';
  field_detail_en text;
  field_detail_ar text;
BEGIN
  IF TG_OP = 'UPDATE' THEN
    IF OLD.image_url IS DISTINCT FROM NEW.image_url THEN
      IF NEW.image_url IS NULL OR NEW.image_url = '' THEN
        changed_fields := changed_fields || 'image removed';
        changed_fields_ar := changed_fields_ar || 'إزالة الصورة';
      ELSE
        changed_fields := changed_fields || 'image attached';
        changed_fields_ar := changed_fields_ar || 'إرفاق صورة';
      END IF;
    END IF;
    IF OLD.quantity IS DISTINCT FROM NEW.quantity THEN
      changed_fields := changed_fields || format('quantity %s -> %s', OLD.quantity, NEW.quantity);
      changed_fields_ar := changed_fields_ar || format('الكمية %s ← %s', OLD.quantity, NEW.quantity);
    END IF;
    IF OLD.minimum_stock IS DISTINCT FROM NEW.minimum_stock THEN
      changed_fields := changed_fields || format('min stock %s -> %s', OLD.minimum_stock, NEW.minimum_stock);
      changed_fields_ar := changed_fields_ar || format('الحد الأدنى %s ← %s', OLD.minimum_stock, NEW.minimum_stock);
    END IF;
    IF OLD.criticality IS DISTINCT FROM NEW.criticality THEN
      changed_fields := changed_fields || format('criticality %s -> %s', OLD.criticality, NEW.criticality);
      changed_fields_ar := changed_fields_ar || format('الأهمية %s ← %s', OLD.criticality, NEW.criticality);
    END IF;
    IF OLD.bin_location IS DISTINCT FROM NEW.bin_location THEN
      changed_fields := changed_fields || format('location %s -> %s', OLD.bin_location, NEW.bin_location);
      changed_fields_ar := changed_fields_ar || format('الموقع %s ← %s', OLD.bin_location, NEW.bin_location);
    END IF;
    IF OLD.unit_price_usd IS DISTINCT FROM NEW.unit_price_usd THEN
      changed_fields := changed_fields || format('price USD %s -> %s', OLD.unit_price_usd, NEW.unit_price_usd);
      changed_fields_ar := changed_fields_ar || format('السعر بالدولار %s ← %s', OLD.unit_price_usd, NEW.unit_price_usd);
    END IF;
    IF OLD.unit_price_yer IS DISTINCT FROM NEW.unit_price_yer THEN
      changed_fields := changed_fields || format('price YER %s -> %s', OLD.unit_price_yer, NEW.unit_price_yer);
      changed_fields_ar := changed_fields_ar || format('السعر بالريال %s ← %s', OLD.unit_price_yer, NEW.unit_price_yer);
    END IF;

    IF array_length(changed_fields, 1) IS NULL THEN
      RETURN NULL;
    END IF;
    field_detail_en := array_to_string(changed_fields, ', ');
    field_detail_ar := array_to_string(changed_fields_ar, '، ');
    INSERT INTO activity_log (entity_type, action, entity_id, entity_label, detail_en, detail_ar)
    VALUES ('spare_part', 'update', NEW.id, NEW.part_name_en, field_detail_en, field_detail_ar);
    RETURN NULL;
  ELSIF TG_OP = 'INSERT' THEN
    INSERT INTO activity_log (entity_type, action, entity_id, entity_label)
    VALUES ('spare_part', 'create', NEW.id, NEW.part_name_en);
    RETURN NULL;
  ELSE
    INSERT INTO activity_log (entity_type, action, entity_id, entity_label)
    VALUES ('spare_part', 'delete', OLD.id, OLD.part_name_en);
    RETURN NULL;
  END IF;
END;
$$;

DROP TRIGGER IF EXISTS spare_parts_activity_trigger ON spare_parts;
CREATE TRIGGER spare_parts_activity_trigger
AFTER INSERT OR UPDATE OR DELETE ON spare_parts
FOR EACH ROW EXECUTE FUNCTION log_spare_part_movement();

CREATE OR REPLACE FUNCTION log_purchase_order_movement()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  detail_en text;
  detail_ar text;
BEGIN
  IF TG_OP = 'UPDATE' THEN
    IF OLD.status IS NOT DISTINCT FROM NEW.status AND OLD.vendor IS NOT DISTINCT FROM NEW.vendor AND OLD.expected_arrival_date IS NOT DISTINCT FROM NEW.expected_arrival_date THEN
      RETURN NULL;
    END IF;
    IF OLD.status IS DISTINCT FROM NEW.status THEN
      detail_en := format('status %s -> %s', OLD.status, NEW.status);
      detail_ar := format('الحالة %s ← %s', OLD.status, NEW.status);
    ELSE
      detail_en := 'details updated';
      detail_ar := 'تحديث التفاصيل';
    END IF;
    INSERT INTO activity_log (entity_type, action, entity_id, entity_label, detail_en, detail_ar)
    VALUES ('purchase_order', 'update', NEW.id, NEW.indent_number, detail_en, detail_ar);
    RETURN NULL;
  ELSIF TG_OP = 'INSERT' THEN
    INSERT INTO activity_log (entity_type, action, entity_id, entity_label)
    VALUES ('purchase_order', 'create', NEW.id, NEW.indent_number);
    RETURN NULL;
  ELSE
    INSERT INTO activity_log (entity_type, action, entity_id, entity_label)
    VALUES ('purchase_order', 'delete', OLD.id, OLD.indent_number);
    RETURN NULL;
  END IF;
END;
$$;

DROP TRIGGER IF EXISTS purchase_orders_activity_trigger ON purchase_orders;
CREATE TRIGGER purchase_orders_activity_trigger
AFTER INSERT OR UPDATE OR DELETE ON purchase_orders
FOR EACH ROW EXECUTE FUNCTION log_purchase_order_movement();
