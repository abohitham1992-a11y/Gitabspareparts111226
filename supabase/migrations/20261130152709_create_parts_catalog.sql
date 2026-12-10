/*
# Create PartVault spare parts catalog

1. New Tables
- `parts` stores the shared inventory catalog used by the internal tool.
- `id` is the stable UUID primary key.
- `part_number` is the searchable stock keeping identifier.
- `name`, `category`, `make`, `model`, and `year` describe fitment and catalog presentation.
- `price` stores the current unit price in dollars.
- `stock_quantity` stores available inventory for low-stock states.
- `location` stores the warehouse shelf or bin.
- `visual_type` identifies the product illustration style used by the catalog cards.
- `created_at` and `updated_at` track record timestamps.

2. Performance
- Add indexes for part number, category, make, model, year, and stock quantity to support fast filtering across large catalogs.

3. Security
- Enable RLS on `parts`.
- Grant catalog CRUD access to anon and authenticated roles because this first version has no sign-in screen and uses a shared internal catalog.
- Add separate policies for each CRUD operation.

4. Seed data
- Add eight representative spare parts so the first catalog screen is immediately useful.
- Seed inserts are idempotent by part number and do not overwrite existing records.
*/

CREATE TABLE IF NOT EXISTS public.parts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  part_number text NOT NULL UNIQUE,
  name text NOT NULL,
  category text NOT NULL,
  make text NOT NULL,
  model text NOT NULL,
  year integer NOT NULL,
  price numeric(10, 2) NOT NULL CHECK (price >= 0),
  stock_quantity integer NOT NULL DEFAULT 0 CHECK (stock_quantity >= 0),
  location text NOT NULL,
  visual_type text NOT NULL DEFAULT 'generic',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.parts ENABLE ROW LEVEL SECURITY;

CREATE INDEX IF NOT EXISTS parts_part_number_idx ON public.parts (part_number);
CREATE INDEX IF NOT EXISTS parts_category_idx ON public.parts (category);
CREATE INDEX IF NOT EXISTS parts_make_model_year_idx ON public.parts (make, model, year);
CREATE INDEX IF NOT EXISTS parts_stock_quantity_idx ON public.parts (stock_quantity);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.parts TO anon, authenticated;

DROP POLICY IF EXISTS "Shared catalog can be read" ON public.parts;
CREATE POLICY "Shared catalog can be read" ON public.parts FOR SELECT TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "Shared catalog can add parts" ON public.parts;
CREATE POLICY "Shared catalog can add parts" ON public.parts FOR INSERT TO anon, authenticated WITH CHECK (true);

DROP POLICY IF EXISTS "Shared catalog can update parts" ON public.parts;
CREATE POLICY "Shared catalog can update parts" ON public.parts FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Shared catalog can remove parts" ON public.parts;
CREATE POLICY "Shared catalog can remove parts" ON public.parts FOR DELETE TO anon, authenticated USING (true);

INSERT INTO public.parts (part_number, name, category, make, model, year, price, stock_quantity, location, visual_type)
VALUES
  ('PV-BRK451', 'Performance Brake Disc', 'Brakes', 'Honda', 'Civic', 2021, 115.50, 24, 'A-12', 'brake-disc'),
  ('PV-SPK890', 'Iridium Spark Plug', 'Ignition', 'Honda', 'Civic', 2021, 22.75, 86, 'B-04', 'spark-plug'),
  ('PV-ALT120', 'Premium Alternator', 'Electrical', 'Honda', 'Civic', 2021, 269.00, 8, 'C-07', 'alternator'),
  ('PV-FLT505', 'Engine Oil Filter', 'Filters', 'Honda', 'Civic', 2021, 14.30, 42, 'D-18', 'oil-filter'),
  ('PV-BAT220', 'EFB Start-Stop Battery', 'Electrical', 'Toyota', 'Corolla', 2020, 184.20, 13, 'C-02', 'battery'),
  ('PV-WIP340', 'All-Season Wiper Blades', 'Exterior', 'Ford', 'Focus', 2019, 32.40, 31, 'E-11', 'wiper'),
  ('PV-FLT531', 'Cabin Air Filter', 'Filters', 'Volkswagen', 'Golf', 2022, 19.80, 6, 'D-21', 'cabin-filter'),
  ('PV-SUS615', 'Front Strut Assembly', 'Suspension', 'Subaru', 'Outback', 2020, 318.00, 4, 'F-03', 'strut')
ON CONFLICT (part_number) DO NOTHING;