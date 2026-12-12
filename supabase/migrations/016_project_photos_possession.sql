-- ==============================================================================
-- 016: Project photos and possession date (inventory gallery)
--
-- 1. projects.possession_date: the month buyers can move in, shown on the
--    gallery cards ("possession Mar 2028"). Stored as the first of the month.
-- 2. Storage bucket "project-photos" for the photo admins upload in Add / Edit
--    property. Its public URL is saved in projects.featured_image (exists
--    since 001). The bucket is public-read so <img> tags can load the photo;
--    only admins can upload, replace or delete files.
--
-- Apply by hand in the Supabase SQL editor. Safe to run more than once.
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- 1. Possession date
-- ------------------------------------------------------------------------------
ALTER TABLE public.projects
    ADD COLUMN IF NOT EXISTS possession_date DATE;

-- ------------------------------------------------------------------------------
-- 2. Photo bucket: 5 MB max, images only
-- ------------------------------------------------------------------------------
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
    'project-photos',
    'project-photos',
    true,
    5242880,
    ARRAY['image/jpeg', 'image/png', 'image/webp']
)
ON CONFLICT (id) DO UPDATE
    SET public = EXCLUDED.public,
        file_size_limit = EXCLUDED.file_size_limit,
        allowed_mime_types = EXCLUDED.allowed_mime_types;

DROP POLICY IF EXISTS "Admins upload project photos" ON storage.objects;
CREATE POLICY "Admins upload project photos"
    ON storage.objects FOR INSERT TO authenticated
    WITH CHECK (bucket_id = 'project-photos' AND public.is_admin());

DROP POLICY IF EXISTS "Admins update project photos" ON storage.objects;
CREATE POLICY "Admins update project photos"
    ON storage.objects FOR UPDATE TO authenticated
    USING (bucket_id = 'project-photos' AND public.is_admin())
    WITH CHECK (bucket_id = 'project-photos' AND public.is_admin());

DROP POLICY IF EXISTS "Admins delete project photos" ON storage.objects;
CREATE POLICY "Admins delete project photos"
    ON storage.objects FOR DELETE TO authenticated
    USING (bucket_id = 'project-photos' AND public.is_admin());
