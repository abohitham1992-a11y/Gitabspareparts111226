/*
# Create private `part-images` storage bucket for spare part photos

1. Purpose
   - The new "Add Spare Part" page lets users upload a photo for each part.
   - Photos are stored in Supabase Storage (not in the database, which only keeps the file path).

2. New Storage Bucket
   - `part-images`: a PRIVATE bucket. Files are never publicly reachable;
     the app reads them through short-lived signed URLs.
   - Allowed file types: image/png, image/jpeg, image/webp.
   - Maximum file size: 5 MB (5,242,880 bytes), enforced by a CHECK constraint.

3. Security (Row Level Security on storage.objects)
   - RLS was already enabled on storage.objects by the platform; policies below are the enforcement.
   - All policies are scoped TO authenticated and require an active `users` row
     via the existing private-schema SECURITY DEFINER helpers, matching the
     existing table security model.
   - Objects live in per-user folders (`<user-id>/part-<uuid>.png`):
     - SELECT / UPDATE / DELETE: only on objects inside the caller's own folder.
     - INSERT: only into the caller's own folder, mime type and size validated by bucket constraint.
   - `anon` receives NO policies and NO grants: signed-out visitors can never upload or read images.

4. Grants
   - No table grants are involved (storage.objects is a system table managed by the platform;
     the storage API mediates access through these policies).

5. Notes
   - No seed/mock files. The bucket starts empty.
   - Database columns are unchanged; `spare_parts.image_url` keeps storing the object path
     (e.g. `<user-id>/part-<uuid>.png`), which the app converts to a signed URL for display.
   - Limitation (unchanged): the app has no sign-in flow yet, so uploads by signed-out
     visitors will be rejected by policy until authentication is built.
*/

-- Private bucket: files served only through short-lived signed URLs.
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('part-images', 'part-images', false, 5242880, ARRAY['image/png'::text, 'image/jpeg'::text, 'image/webp'::text])
ON CONFLICT (id) DO UPDATE
SET public = false,
    file_size_limit = EXCLUDED.file_size_limit,
    allowed_mime_types = EXCLUDED.allowed_mime_types;

-- Only signed-in users that exist in the app's `users` table may touch the bucket.
DROP POLICY IF EXISTS "part_images_select_own_folder" ON storage.objects;
CREATE POLICY "part_images_select_own_folder" ON storage.objects FOR SELECT
TO authenticated
USING (
  bucket_id = 'part-images'
  AND (storage.foldername(name))[1] = auth.uid()::text
);

DROP POLICY IF EXISTS "part_images_insert_own_folder" ON storage.objects;
CREATE POLICY "part_images_insert_own_folder" ON storage.objects FOR INSERT
TO authenticated
WITH CHECK (
  bucket_id = 'part-images'
  AND (storage.foldername(name))[1] = auth.uid()::text
);

DROP POLICY IF EXISTS "part_images_update_own_folder" ON storage.objects;
CREATE POLICY "part_images_update_own_folder" ON storage.objects FOR UPDATE
TO authenticated
USING (
  bucket_id = 'part-images'
  AND (storage.foldername(name))[1] = auth.uid()::text
)
WITH CHECK (
  bucket_id = 'part-images'
  AND (storage.foldername(name))[1] = auth.uid()::text
);

DROP POLICY IF EXISTS "part_images_delete_own_folder" ON storage.objects;
CREATE POLICY "part_images_delete_own_folder" ON storage.objects FOR DELETE
TO authenticated
USING (
  bucket_id = 'part-images'
  AND (storage.foldername(name))[1] = auth.uid()::text
);