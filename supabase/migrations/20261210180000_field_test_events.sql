-- Phase 6 : mesures du test terrain. Activées seulement si le frontend est construit avec
-- NEXT_PUBLIC_FIELD_TEST=1. Données pseudonymes (liées au compte), sans contenu : ni texte dicté, ni audio,
-- ni prix, seulement la tâche, la durée et si les valeurs dictées ont été corrigées avant publication.
-- Seuls les participants inscrits par l'équipe peuvent écrire (le drapeau ne protège que l'interface).
BEGIN;

CREATE TABLE IF NOT EXISTS public.field_test_participants (
  user_id UUID PRIMARY KEY REFERENCES public.users(id) ON DELETE CASCADE,
  added_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE public.field_test_participants ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.field_test_participants FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE public.field_test_participants TO service_role;

CREATE TABLE IF NOT EXISTS public.field_test_events (
  id BIGSERIAL PRIMARY KEY,
  user_id UUID NOT NULL DEFAULT auth.uid() REFERENCES public.users(id) ON DELETE CASCADE,
  tache TEXT NOT NULL CHECK (tache IN ('publier_produit', 'livrer')),
  resultat TEXT NOT NULL CHECK (resultat IN ('reussi', 'echec')),
  langue TEXT NOT NULL CHECK (langue IN ('fr', 'wo')),
  duree_s INTEGER CHECK (duree_s BETWEEN 0 AND 7200),
  voix BOOLEAN NOT NULL DEFAULT FALSE,
  prix_dicte BOOLEAN,
  prix_corrige BOOLEAN,
  quantite_dictee BOOLEAN,
  quantite_corrigee BOOLEAN,
  essais_code SMALLINT CHECK (essais_code BETWEEN 0 AND 50),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_field_test_events_created ON public.field_test_events(created_at);

-- Chacun n'écrit que ses propres mesures et n'en lit aucune : l'analyse se fait avec la clé
-- service (éditeur SQL de Supabase), voir docs/TEST_TERRAIN.md.
ALTER TABLE public.field_test_events ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.field_test_events FROM PUBLIC, anon, authenticated;
-- Ni id ni created_at : la base les pose (pas d'identifiants « réservés » ni de dates antidatées).
GRANT INSERT (
  tache, resultat, langue, duree_s, voix, prix_dicte, prix_corrige, quantite_dictee, quantite_corrigee, essais_code
) ON TABLE public.field_test_events TO authenticated;
GRANT USAGE ON SEQUENCE public.field_test_events_id_seq TO authenticated;
GRANT ALL ON TABLE public.field_test_events TO service_role;
-- Contrôle dans une fonction SECURITY DEFINER : la politique lit des tables que l'utilisateur ne peut pas lire.
CREATE OR REPLACE FUNCTION public.field_test_can_record()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (SELECT 1 FROM public.field_test_participants fp WHERE fp.user_id = auth.uid())
    -- Au plus 200 mesures par participant et par jour.
    AND (
      SELECT COUNT(*) FROM public.field_test_events e
      WHERE e.user_id = auth.uid() AND e.created_at > NOW() - INTERVAL '1 day'
    ) < 200;
$$;
REVOKE ALL ON FUNCTION public.field_test_can_record() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.field_test_can_record() TO authenticated;

DROP POLICY IF EXISTS "Users insert their own field test events" ON public.field_test_events;
CREATE POLICY "Users insert their own field test events"
  ON public.field_test_events FOR INSERT
  WITH CHECK (user_id = auth.uid() AND public.field_test_can_record());

-- Inscrire un participant (éditeur SQL, après son accord) :
--   INSERT INTO public.field_test_participants (user_id) VALUES ('<uuid du compte>');

COMMIT;
