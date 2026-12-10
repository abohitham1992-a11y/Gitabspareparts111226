/*
# Allow public (no sign-in) read access to spare_parts

1. Problem
   - The app has no sign-in flow yet, so every visitor's browser talks to
     Supabase as the `anon` role.
   - `spare_parts` only had a SELECT policy for `authenticated`, and `anon`
     had no SELECT grant, so every catalog/table/search/dashboard read of
     spare parts failed with "permission denied" and the pages showed
     "We could not load spare parts right now."

2. Changes
   - `spare_parts`: grant SELECT to `anon` and add a public read-only policy.
     Browsing the parts catalog is intentionally public in the current
     no-sign-in mode, matching the legacy `parts` table.
   - No write access is added: INSERT/UPDATE/DELETE still require an
     authenticated admin or inventory manager (existing policies unchanged).

3. Security
   - Read-only: `anon` can never create, change, or delete spare parts.
   - `purchase_requests`, `notifications`, `users`, `locations`,
     `manufacturers` remain authenticated-only (no anon grants added).

4. Notes
   - `spare_parts` is currently empty; pages will show their empty state
     ("No spare parts found") until real parts are added.
   - Idempotent: DROP POLICY IF EXISTS + GRANT are re-runnable.
*/

GRANT SELECT ON spare_parts TO anon;

DROP POLICY IF EXISTS "Public catalog can read spare parts" ON spare_parts;
CREATE POLICY "Public catalog can read spare parts" ON spare_parts
FOR SELECT
TO anon
USING (true);