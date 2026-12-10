/*
# Create private `part-images` storage bucket for spare part photos

1. Purpose
   - The new "Add Spare Part" page lets users upload a photo for each part.
   - Photos are stored in Supabase Storage (not in the database, which only keeps the file path).

2. New Storage Bucket
   - `part-images`: a PRIVATE bucket. Files are never publicly reachable;
     the app reads them through short-lived signed URLs.
   - Allowed file types: image/png, image/jpeg, image/webp.
   - Maximum file size: 5 MB (5,242,880 bytes), enforced by the bucket setting.

3. Security (policies on storage.objects)
   - All policies are scoped TO authenticated and folder-scoped: every object
     lives in a per-user folder (`<user-id>/part-<uuid>.png`) and a caller may
     only read, update, delete, or create objects inside their own
     `auth.uid()` folder.
   - `anon` receives NO policies and NO grants: signed-out visitors can never
     upload or read images.
   - Note: unlike the `spare_parts` table policies, these storage policies do
     not require an active `users` row — folder isolation is the boundary.

4. Grants
   - No table grants are involved (storage.objects access is mediated by the
     storage API through the policies above).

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

-- Only signed-in users may touch the bucket, and only inside their own folder.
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