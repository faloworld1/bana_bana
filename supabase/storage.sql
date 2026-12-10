-- Bana-Bana — Configuration Storage Supabase
-- À exécuter après schema.sql dans l'éditeur SQL

-- Bucket pour photos produits (images compressées)
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'product-photos',
  'product-photos',
  true,
  2097152,  -- 2 Mo max (optimisé 3G)
  ARRAY['image/jpeg', 'image/png', 'image/webp']
)
ON CONFLICT (id) DO NOTHING;

-- Lecture publique des photos produits
CREATE POLICY "Photos produits lisibles par tous"
  ON storage.objects FOR SELECT
  USING (bucket_id = 'product-photos');

-- Upload par agriculteurs authentifiés
CREATE POLICY "Agriculteurs peuvent uploader photos"
  ON storage.objects FOR INSERT
  WITH CHECK (
    bucket_id = 'product-photos'
    AND auth.role() = 'authenticated'
    AND auth.uid()::text = (storage.foldername(name))[1]
    AND EXISTS (
      SELECT 1 FROM public.users u
      WHERE u.id = auth.uid() AND u.role = 'agriculteur'
    )
  );

-- Mise à jour/suppression par le propriétaire
CREATE POLICY "Propriétaire peut modifier ses photos"
  ON storage.objects FOR UPDATE
  USING (
    bucket_id = 'product-photos'
    AND auth.uid()::text = (storage.foldername(name))[1]
    AND EXISTS (
      SELECT 1 FROM public.users u
      WHERE u.id = auth.uid() AND u.role = 'agriculteur'
    )
  );

CREATE POLICY "Propriétaire peut supprimer ses photos"
  ON storage.objects FOR DELETE
  USING (
    bucket_id = 'product-photos'
    AND auth.uid()::text = (storage.foldername(name))[1]
    AND EXISTS (
      SELECT 1 FROM public.users u
      WHERE u.id = auth.uid() AND u.role = 'agriculteur'
    )
  );
