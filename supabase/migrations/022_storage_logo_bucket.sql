-- Créer le bucket de stockage pour les logos d'entrepreneurs
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'entrepreneur-logos',
  'entrepreneur-logos',
  true,
  2097152,  -- 2 Mo
  ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/svg+xml']
)
ON CONFLICT (id) DO NOTHING;

-- Politique : un entrepreneur peut uploader dans son propre dossier
CREATE POLICY "Entrepreneurs can upload their own logo"
  ON storage.objects
  FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'entrepreneur-logos'
    AND (storage.foldername(name))[1] = (
      SELECT id::text FROM entrepreneurs WHERE auth_user_id = auth.uid() LIMIT 1
    )
  );

-- Politique : un entrepreneur peut mettre à jour / remplacer son logo
CREATE POLICY "Entrepreneurs can update their own logo"
  ON storage.objects
  FOR UPDATE
  TO authenticated
  USING (
    bucket_id = 'entrepreneur-logos'
    AND (storage.foldername(name))[1] = (
      SELECT id::text FROM entrepreneurs WHERE auth_user_id = auth.uid() LIMIT 1
    )
  );

-- Politique : un entrepreneur peut supprimer son logo
CREATE POLICY "Entrepreneurs can delete their own logo"
  ON storage.objects
  FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'entrepreneur-logos'
    AND (storage.foldername(name))[1] = (
      SELECT id::text FROM entrepreneurs WHERE auth_user_id = auth.uid() LIMIT 1
    )
  );

-- Politique : lecture publique (les logos sont affichés aux clients)
CREATE POLICY "Public can read logos"
  ON storage.objects
  FOR SELECT
  TO public
  USING (bucket_id = 'entrepreneur-logos');
