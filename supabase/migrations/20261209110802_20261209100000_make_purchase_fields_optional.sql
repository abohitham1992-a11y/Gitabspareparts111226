/*
# Make purchase order details optional and add required parts description

1. Purpose
   - Purchasing users may need to create an order before the vendor or material number is known.
   - The order should also capture a written description of the requested parts.

2. Modified table
- `purchase_orders`
- `material_number`: now nullable because it is optional during initial entry.
- `vendor`: now nullable because it is optional during initial entry.
- `required_parts_description`: new nullable text field for describing the requested parts.

3. Security
   - No access model changes are made.
   - Existing RLS policies and grants continue to protect the `purchase_orders` table.
   - Existing records are preserved; changing the two fields to nullable only allows future and existing records to omit those values.

4. Important notes
   - The purchasing form and display views will show an em dash when an optional value is empty.
   - The description is stored as user-entered text and is not required.
*/

ALTER TABLE public.purchase_orders
  ALTER COLUMN material_number DROP NOT NULL,
  ALTER COLUMN vendor DROP NOT NULL;

ALTER TABLE public.purchase_orders
  ADD COLUMN IF NOT EXISTS required_parts_description text;