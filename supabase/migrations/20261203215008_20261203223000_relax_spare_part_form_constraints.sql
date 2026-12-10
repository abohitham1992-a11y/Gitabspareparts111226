/*
# Relax spare_parts form constraints (optional manufacturer, single location field)

1. Purpose
   - The Add/Edit Spare Part form is being simplified at the user's request:
     - "Manufacturer" becomes optional.
     - Stock and pricing fields become optional (empty saves as 0).
     - The four separate storage-location fields (warehouse, rack, shelf, bin)
       become one single "Storage location" field.
     - Equipment details become one field instead of two.

2. Column changes on `spare_parts` (no data removed; only constraints relaxed)
   - `manufacturer`: DROP NOT NULL (was NOT NULL with FK to manufacturers).
     The foreign key itself stays: a value entered must still exist in
     `manufacturers`; empty is now allowed and stored as NULL.
   - `warehouse`, `rack`, `shelf`: DROP NOT NULL. These columns are kept for
     structured location data managed elsewhere; the simplified form no longer
     fills them, so they save as NULL. Existing values are untouched, and on
     edit the form no longer overwrites them.
   - `bin_location`: the FK to `locations(bin_location)` is dropped so the
     single free-text "Storage location" field accepts any location code
     (the `locations` table has no management UI yet and is empty, which
     would otherwise reject every new code). The column stays NOT NULL and
     its index is kept. The `locations` table itself is unchanged.

3. Security
   - No policy or grant changes. RLS and the existing role matrix are untouched.

4. Notes
   - Nullable columns are reflected in the app's TypeScript row types.
   - Existing rows keep all their current values.
*/

ALTER TABLE public.spare_parts ALTER COLUMN manufacturer DROP NOT NULL;
ALTER TABLE public.spare_parts ALTER COLUMN warehouse DROP NOT NULL;
ALTER TABLE public.spare_parts ALTER COLUMN rack DROP NOT NULL;
ALTER TABLE public.spare_parts ALTER COLUMN shelf DROP NOT NULL;

ALTER TABLE public.spare_parts DROP CONSTRAINT IF EXISTS spare_parts_bin_location_fkey;