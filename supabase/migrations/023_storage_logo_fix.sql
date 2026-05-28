-- Correction de la migration 022 : la politique utilisait entrepreneurs.auth_user_id
-- qui n'existe pas — ce champ est sur entrepreneur_users.

-- Créer le bucket si la migration 022 a échoué avant d'y arriver
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'entrepreneur-logos',
  'entrepreneur-logos',
  true,
  2097152,  -- 2 Mo
  ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/svg+xml']
)
ON CONFLICT (id) DO NOTHING;

-- Supprimer les politiques incorrectes si elles ont été partiellement créées
DROP POLICY IF EXISTS "Entrepreneurs can upload their own logo"  ON storage.objects;
DROP POLICY IF EXISTS "Entrepreneurs can update their own logo"  ON storage.objects;
DROP POLICY IF EXISTS "Entrepreneurs can delete their own logo"  ON storage.objects;
DROP POLICY IF EXISTS "Public can read logos"                    ON storage.objects;

-- Upload : l'entrepreneur peut écrire uniquement dans son propre dossier {entrepreneur_id}/
CREATE POLICY "Entrepreneurs can upload their own logo"
  ON storage.objects
  FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'entrepreneur-logos'
    AND (storage.foldername(name))[1] = (
      SELECT eu.entrepreneur_id::text
      FROM entrepreneur_users eu
      WHERE eu.auth_user_id = auth.uid()
      LIMIT 1
    )
  );

-- Remplacement (upsert) du logo
CREATE POLICY "Entrepreneurs can update their own logo"
  ON storage.objects
  FOR UPDATE
  TO authenticated
  USING (
    bucket_id = 'entrepreneur-logos'
    AND (storage.foldername(name))[1] = (
      SELECT eu.entrepreneur_id::text
      FROM entrepreneur_users eu
      WHERE eu.auth_user_id = auth.uid()
      LIMIT 1
    )
  );

-- Suppression du logo
CREATE POLICY "Entrepreneurs can delete their own logo"
  ON storage.objects
  FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'entrepreneur-logos'
    AND (storage.foldername(name))[1] = (
      SELECT eu.entrepreneur_id::text
      FROM entrepreneur_users eu
      WHERE eu.auth_user_id = auth.uid()
      LIMIT 1
    )
  );

-- Lecture publique : les logos sont affichés aux clients (factures, page de confirmation)
CREATE POLICY "Public can read logos"
  ON storage.objects
  FOR SELECT
  TO public
  USING (bucket_id = 'entrepreneur-logos');
