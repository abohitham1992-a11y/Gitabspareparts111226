/*
# Allow public workspace part image uploads

1. Purpose
   - The spare-parts workspace currently operates without a sign-in screen.
   - The image uploader must therefore work for the anonymous browser session used by the public workspace.

2. Storage changes
   - Keep the existing private `part-images` bucket, file type restrictions, and 5 MB size limit.
   - Permit anonymous and authenticated users to create and read objects only inside the dedicated `public` folder.
   - Existing authenticated users retain access to their own user-id folders through the existing policies.

3. Security
   - The public workspace is intentionally shared, so `anon` access is limited to the `public` folder and the `part-images` bucket.
   - No storage access is granted outside the explicit bucket and folder predicates.
   - Bucket-level MIME type and size restrictions remain enforced by Supabase Storage.

4. Important notes
   - New browser uploads use `public/part-<uuid>.<extension>` paths.
   - Images remain in a private bucket and are displayed through short-lived signed URLs.
*/

DROP POLICY IF EXISTS "part_images_select_public_folder" ON storage.objects;
CREATE POLICY "part_images_select_public_folder" ON storage.objects FOR SELECT
TO anon, authenticated
USING (
  bucket_id = 'part-images'
  AND (storage.foldername(name))[1] = 'public'
);

DROP POLICY IF EXISTS "part_images_insert_public_folder" ON storage.objects;
CREATE POLICY "part_images_insert_public_folder" ON storage.objects FOR INSERT
TO anon, authenticated
WITH CHECK (
  bucket_id = 'part-images'
  AND (storage.foldername(name))[1] = 'public'
);