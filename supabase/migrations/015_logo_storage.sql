-- Bucket Supabase Storage pour les logos d'entreprise
-- logo_url est déjà dans la table entrepreneurs (001_initial_schema.sql)

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'entrepreneur-logos',
  'entrepreneur-logos',
  true,
  2097152,  -- 2 MB max
  ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/svg+xml']
)
ON CONFLICT (id) DO NOTHING;

-- Tout utilisateur authentifié peut uploader dans ce bucket
DROP POLICY IF EXISTS "entrepreneur_logos_insert" ON storage.objects;
CREATE POLICY "entrepreneur_logos_insert" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'entrepreneur-logos');

-- Lecture publique (logo affiché sans auth)
DROP POLICY IF EXISTS "entrepreneur_logos_select" ON storage.objects;
CREATE POLICY "entrepreneur_logos_select" ON storage.objects
  FOR SELECT TO public
  USING (bucket_id = 'entrepreneur-logos');

-- Remplacement du logo existant
DROP POLICY IF EXISTS "entrepreneur_logos_update" ON storage.objects;
CREATE POLICY "entrepreneur_logos_update" ON storage.objects
  FOR UPDATE TO authenticated
  USING (bucket_id = 'entrepreneur-logos');

-- Suppression
DROP POLICY IF EXISTS "entrepreneur_logos_delete" ON storage.objects;
CREATE POLICY "entrepreneur_logos_delete" ON storage.objects
  FOR DELETE TO authenticated
  USING (bucket_id = 'entrepreneur-logos');
