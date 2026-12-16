-- Espace équipe : membres de l'équipe, validation des livreurs, masquage d'annonces.
--
-- - `staff` : membres de l'équipe. Ajout seulement en SQL (éditeur Supabase), jamais depuis le site.
-- - Livreurs : un compte livreur n'est utilisable qu'une fois validé par l'équipe (appel, pièce
--   d'identité). Avant : aucune mission visible, aucune acceptation possible (vérifié en base).
-- - Annonces : l'équipe peut masquer une annonce (motif obligatoire). Elle reste visible pour
--   l'agriculteur, l'équipe et les personnes qui l'ont déjà commandée ou livrée. Elle ne peut
--   plus être commandée, confirmée ni supprimée (pour être republiée sous le même identifiant).
-- - Les fonctions d'aide des politiques vivent dans le schéma `private`, non exposé par l'API :
--   utilisables par les politiques, pas appelables en RPC.
BEGIN;

CREATE SCHEMA IF NOT EXISTS private;
REVOKE ALL ON SCHEMA private FROM PUBLIC;
GRANT USAGE ON SCHEMA private TO anon, authenticated, service_role;

-- 1. Équipe -------------------------------------------------------------------------------
CREATE TABLE public.staff (
  user_id UUID PRIMARY KEY REFERENCES public.users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE public.staff ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.staff FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE public.staff TO service_role;

CREATE OR REPLACE FUNCTION public.is_staff()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (SELECT 1 FROM public.staff s WHERE s.user_id = auth.uid());
$$;

-- 2. Validation des livreurs ---------------------------------------------------------------
CREATE TABLE public.driver_verifications (
  user_id UUID PRIMARY KEY REFERENCES public.users(id) ON DELETE CASCADE,
  statut TEXT NOT NULL CHECK (statut IN ('valide', 'refuse')),
  note TEXT CHECK (note IS NULL OR char_length(note) <= 500),
  decide_par UUID REFERENCES public.users(id) ON DELETE SET NULL,
  decide_le TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE public.driver_verifications ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.driver_verifications FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE public.driver_verifications TO service_role;

-- Livreurs qui travaillaient déjà (au moins une mission prise) : validés d'office, dans la même
-- transaction, pour qu'ils gardent leurs missions sans interruption. Les autres attendent l'équipe.
INSERT INTO public.driver_verifications (user_id, statut, note)
SELECT u.id, 'valide', 'Actif avant l’espace équipe'
FROM public.users u
WHERE u.role = 'livreur'
  AND EXISTS (SELECT 1 FROM public.deliveries d WHERE d.livreur_id = u.id)
ON CONFLICT (user_id) DO NOTHING;

-- Usage interne (politiques, déclencheurs) : schéma privé, pour ne pas sonder les autres comptes.
CREATE OR REPLACE FUNCTION private.driver_is_verified(p_user_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.driver_verifications v
    WHERE v.user_id = p_user_id AND v.statut = 'valide'
  );
$$;

CREATE OR REPLACE FUNCTION private.i_am_verified_driver()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT private.driver_is_verified(auth.uid());
$$;

-- État de mon compte livreur : en_attente (aucune décision), valide ou refuse.
CREATE OR REPLACE FUNCTION public.my_driver_status()
RETURNS TEXT
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT COALESCE(
    (SELECT v.statut FROM public.driver_verifications v WHERE v.user_id = auth.uid()),
    'en_attente'
  );
$$;

-- Aucun chemin (fonction ou écriture directe) ne peut confier une mission à un livreur non validé.
CREATE OR REPLACE FUNCTION public.enforce_verified_driver()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF NEW.livreur_id IS NOT NULL
    AND (TG_OP = 'INSERT' OR NEW.livreur_id IS DISTINCT FROM OLD.livreur_id) THEN
    -- FOR SHARE : si un refus est en cours d'enregistrement, on attend sa fin et on relit.
    PERFORM 1 FROM public.driver_verifications v
    WHERE v.user_id = NEW.livreur_id AND v.statut = 'valide'
    FOR SHARE;
    IF NOT FOUND THEN
      RAISE EXCEPTION USING MESSAGE = 'Ce compte livreur n’est pas encore validé par l’équipe',
        ERRCODE = 'P0001', HINT = 'driver_not_verified';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS deliveries_verified_driver ON public.deliveries;
CREATE TRIGGER deliveries_verified_driver
  BEFORE INSERT OR UPDATE OF livreur_id ON public.deliveries
  FOR EACH ROW EXECUTE FUNCTION public.enforce_verified_driver();

-- Les missions libres ne sont visibles que des livreurs validés (adresses de départ et d'arrivée).
DROP POLICY IF EXISTS "Livreurs can view available deliveries" ON public.deliveries;
CREATE POLICY "Livreurs can view available deliveries"
  ON public.deliveries FOR SELECT
  USING (
    livreur_id = auth.uid()
    OR (statut = 'disponible' AND private.i_am_verified_driver())
  );

CREATE OR REPLACE FUNCTION public.available_missions()
RETURNS TABLE (
  id UUID,
  statut public.delivery_status,
  adresse_depart TEXT,
  adresse_arrivee TEXT,
  vehicule_requis public.vehicle_type,
  created_at TIMESTAMPTZ,
  quantite NUMERIC,
  frais_livraison_xof NUMERIC,
  produit_nom TEXT,
  produit_commune TEXT
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.users u WHERE u.id = auth.uid() AND u.role = 'livreur') THEN
    RAISE EXCEPTION USING MESSAGE = 'Réservé aux livreurs';
  END IF;
  IF NOT private.driver_is_verified(auth.uid()) THEN
    RAISE EXCEPTION USING MESSAGE = 'Ce compte livreur n’est pas encore validé par l’équipe',
      ERRCODE = 'P0001', HINT = 'driver_not_verified';
  END IF;
  RETURN QUERY
  SELECT d.id, d.statut, d.adresse_depart, d.adresse_arrivee, d.vehicule_requis, d.created_at,
         o.quantite::NUMERIC, o.frais_livraison_xof::NUMERIC, p.nom::TEXT, p.commune::TEXT
  FROM public.deliveries d
  JOIN public.orders o ON o.id = d.order_id
  JOIN public.products p ON p.id = o.product_id
  WHERE d.statut = 'disponible' AND d.livreur_id IS NULL
  ORDER BY d.created_at DESC
  LIMIT 100;
END;
$$;

-- Acceptation : un livreur non validé est refusé avant toute lecture de la mission
-- (le déclencheur reste le filet de sécurité). Corps repris de 20261210170000.
CREATE OR REPLACE FUNCTION public.accept_delivery(p_delivery_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_role public.user_role;
  v_status public.delivery_status;
  v_driver_id UUID;
  v_weight NUMERIC(10, 2);
  v_capacity INTEGER;
BEGIN
  SELECT u.role INTO v_role FROM public.users u WHERE u.id = auth.uid();
  IF v_role IS DISTINCT FROM 'livreur'::public.user_role THEN
    RAISE EXCEPTION USING MESSAGE = 'Seul un livreur peut accepter une mission';
  END IF;
  IF NOT private.driver_is_verified(auth.uid()) THEN
    RAISE EXCEPTION USING MESSAGE = 'Ce compte livreur n’est pas encore validé par l’équipe',
      ERRCODE = 'P0001', HINT = 'driver_not_verified';
  END IF;

  SELECT v.capacite_kg INTO v_capacity FROM public.driver_vehicles v WHERE v.user_id = auth.uid();
  IF NOT FOUND THEN
    RAISE EXCEPTION USING MESSAGE = 'Indiquez d’abord votre véhicule', ERRCODE = 'P0001', HINT = 'vehicle_missing';
  END IF;

  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext('accept_delivery:' || auth.uid()::TEXT));
  IF (
    SELECT COUNT(*) FROM public.deliveries a
    WHERE a.livreur_id = auth.uid() AND a.statut IN ('acceptee', 'en_cours')
  ) >= 3 THEN
    RAISE EXCEPTION USING MESSAGE = 'Terminez d’abord vos missions en cours', ERRCODE = 'P0001', HINT = 'too_many_missions';
  END IF;

  SELECT d.statut, d.livreur_id, o.quantite INTO v_status, v_driver_id, v_weight
  FROM public.deliveries d
  JOIN public.orders o ON o.id = d.order_id
  WHERE d.id = p_delivery_id
  FOR UPDATE OF d;
  IF NOT FOUND
    OR v_status IS DISTINCT FROM 'disponible'::public.delivery_status
    OR v_driver_id IS NOT NULL THEN
    RAISE EXCEPTION USING MESSAGE = 'Cette mission n’est plus disponible';
  END IF;
  IF v_weight > v_capacity THEN
    RAISE EXCEPTION USING MESSAGE = 'Votre véhicule est trop petit pour cette livraison', ERRCODE = 'P0001', HINT = 'vehicle_too_small';
  END IF;

  UPDATE public.deliveries d
  SET livreur_id = auth.uid(),
      statut = 'acceptee',
      date_acceptation = NOW(),
      latitude_depart = fl.latitude,
      longitude_depart = fl.longitude,
      latitude_arrivee = o.livraison_latitude,
      longitude_arrivee = o.livraison_longitude
  FROM public.orders o
  JOIN public.products p ON p.id = o.product_id
  LEFT JOIN public.farmer_locations fl ON fl.user_id = p.user_id
  WHERE d.id = p_delivery_id AND o.id = d.order_id;
END;
$$;

-- Liste des livreurs pour l'équipe (le téléphone n'est lisible que par cette fonction).
CREATE OR REPLACE FUNCTION public.staff_drivers()
RETURNS TABLE (
  user_id UUID,
  nom TEXT,
  telephone TEXT,
  commune TEXT,
  inscrit_le TIMESTAMPTZ,
  vehicule public.vehicle_type,
  capacite_kg INTEGER,
  statut TEXT,
  note TEXT,
  decide_le TIMESTAMPTZ,
  missions_terminees BIGINT,
  missions_en_cours BIGINT
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF NOT public.is_staff() THEN
    RAISE EXCEPTION USING MESSAGE = 'Réservé à l’équipe', ERRCODE = 'P0001', HINT = 'staff_only';
  END IF;
  RETURN QUERY
  SELECT u.id, u.nom::TEXT, u.telephone::TEXT, u.commune::TEXT, u.created_at,
         dv.type, dv.capacite_kg::INTEGER,
         COALESCE(v.statut, 'en_attente')::TEXT, v.note::TEXT, v.decide_le,
         (SELECT COUNT(*) FROM public.deliveries d WHERE d.livreur_id = u.id AND d.statut = 'terminee'),
         (SELECT COUNT(*) FROM public.deliveries d
            WHERE d.livreur_id = u.id AND d.statut IN ('acceptee', 'en_cours'))
  FROM public.users u
  LEFT JOIN public.driver_vehicles dv ON dv.user_id = u.id
  LEFT JOIN public.driver_verifications v ON v.user_id = u.id
  WHERE u.role = 'livreur'
  ORDER BY (v.statut IS NULL) DESC, u.created_at DESC
  LIMIT 500;
END;
$$;

-- Décision de l'équipe. Refuser un livreur rend ses missions acceptées mais pas encore
-- commencées (marchandise pas encore prise) ; leur délai de 72 h repart de zéro (updated_at).
-- Une mission en route reste au livreur (il a la marchandise) : l'équipe l'appelle, puis la laisse
-- finir ou l'annule avec staff_cancel_driver_missions.
CREATE OR REPLACE FUNCTION public.staff_decide_driver(
  p_user_id UUID,
  p_decision TEXT,
  p_note TEXT DEFAULT NULL
)
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_released INTEGER := 0;
BEGIN
  IF NOT public.is_staff() THEN
    RAISE EXCEPTION USING MESSAGE = 'Réservé à l’équipe', ERRCODE = 'P0001', HINT = 'staff_only';
  END IF;
  IF p_user_id = auth.uid() THEN
    RAISE EXCEPTION USING MESSAGE = 'Un membre de l’équipe ne décide pas pour son propre compte',
      ERRCODE = 'P0001', HINT = 'self_decision';
  END IF;
  IF p_decision NOT IN ('valide', 'refuse') THEN
    RAISE EXCEPTION USING MESSAGE = 'Décision invalide', ERRCODE = 'P0001', HINT = 'invalid_decision';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.users u WHERE u.id = p_user_id AND u.role = 'livreur') THEN
    RAISE EXCEPTION USING MESSAGE = 'Livreur introuvable', ERRCODE = 'P0001', HINT = 'driver_not_found';
  END IF;
  IF p_decision = 'refuse' AND NULLIF(BTRIM(p_note), '') IS NULL THEN
    RAISE EXCEPTION USING MESSAGE = 'Indiquez le motif du refus', ERRCODE = 'P0001', HINT = 'note_required';
  END IF;

  INSERT INTO public.driver_verifications (user_id, statut, note, decide_par, decide_le)
  VALUES (p_user_id, p_decision, NULLIF(BTRIM(p_note), ''), auth.uid(), NOW())
  ON CONFLICT (user_id) DO UPDATE
    SET statut = EXCLUDED.statut, note = EXCLUDED.note,
        decide_par = EXCLUDED.decide_par, decide_le = EXCLUDED.decide_le;

  IF p_decision = 'refuse' THEN
    UPDATE public.deliveries
    SET livreur_id = NULL, statut = 'disponible', date_acceptation = NULL,
        latitude_depart = NULL, longitude_depart = NULL,
        latitude_arrivee = NULL, longitude_arrivee = NULL
    WHERE livreur_id = p_user_id AND statut = 'acceptee';
    GET DIAGNOSTICS v_released = ROW_COUNT;
  END IF;
  RETURN v_released;
END;
$$;

-- Livreur refusé qui a encore des livraisons : l'équipe les annule (commande annulée, acheteur
-- remboursé). Remettre en libre une mission en route n'aurait pas de sens : la marchandise est
-- chez l'ancien livreur, l'équipe la récupère par téléphone. Le stock n'est rendu que pour une
-- mission pas encore commencée. Réservé aux livreurs déjà refusés : un livreur encore validé
-- pourrait reprendre aussitôt la même mission.
CREATE OR REPLACE FUNCTION public.staff_cancel_driver_missions(p_user_id UUID)
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  r RECORD;
  v_count INTEGER := 0;
BEGIN
  IF NOT public.is_staff() THEN
    RAISE EXCEPTION USING MESSAGE = 'Réservé à l’équipe', ERRCODE = 'P0001', HINT = 'staff_only';
  END IF;
  IF p_user_id = auth.uid() THEN
    RAISE EXCEPTION USING MESSAGE = 'Un membre de l’équipe ne décide pas pour son propre compte',
      ERRCODE = 'P0001', HINT = 'self_decision';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.driver_verifications v WHERE v.user_id = p_user_id AND v.statut = 'refuse'
  ) THEN
    RAISE EXCEPTION USING MESSAGE = 'Refusez d’abord ce livreur', ERRCODE = 'P0001', HINT = 'refuse_first';
  END IF;

  FOR r IN
    SELECT d.id AS delivery_id, d.statut AS delivery_statut, o.id AS order_id, o.product_id, o.quantite
    FROM public.deliveries d
    JOIN public.orders o ON o.id = d.order_id
    WHERE d.livreur_id = p_user_id AND d.statut IN ('acceptee', 'en_cours')
    FOR UPDATE OF d, o
  LOOP
    UPDATE public.deliveries SET statut = 'annulee' WHERE id = r.delivery_id;
    UPDATE public.orders
    SET statut = 'annulee',
        paiement_statut = CASE WHEN paiement_statut = 'escrowe_demo' THEN 'rembourse_demo'
                               ELSE paiement_statut END
    WHERE id = r.order_id;
    IF r.delivery_statut = 'acceptee' THEN
      UPDATE public.products
      SET quantite = LEAST(quantite + r.quantite, 99999999.99),
          statut = CASE WHEN statut = 'epuise'::public.product_status
                        THEN 'disponible'::public.product_status ELSE statut END
      WHERE id = r.product_id;
    END IF;
    v_count := v_count + 1;
  END LOOP;
  RETURN v_count;
END;
$$;

-- 3. Masquage d'annonces --------------------------------------------------------------------
CREATE TABLE public.product_moderation (
  product_id UUID PRIMARY KEY REFERENCES public.products(id) ON DELETE CASCADE,
  motif TEXT NOT NULL CHECK (char_length(BTRIM(motif)) BETWEEN 1 AND 300),
  masque_par UUID REFERENCES public.users(id) ON DELETE SET NULL,
  masque_le TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE public.product_moderation ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.product_moderation FROM PUBLIC, anon, authenticated;
GRANT SELECT (product_id, motif, masque_le) ON TABLE public.product_moderation TO authenticated;
GRANT ALL ON TABLE public.product_moderation TO service_role;
-- L'agriculteur voit pourquoi son annonce est masquée ; l'équipe voit tout.
CREATE POLICY "Owners and staff can view moderation"
  ON public.product_moderation FOR SELECT
  USING (
    public.is_staff()
    OR EXISTS (
      SELECT 1 FROM public.products p
      WHERE p.id = product_moderation.product_id AND p.user_id = auth.uid()
    )
  );

-- Qui peut voir une annonce : tout le monde si elle n'est pas masquée ; sinon son agriculteur,
-- l'équipe, et les acheteurs ou livreurs d'une commande passée sur elle.
CREATE OR REPLACE FUNCTION private.product_is_hidden(p_product_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (SELECT 1 FROM public.product_moderation m WHERE m.product_id = p_product_id);
$$;

CREATE OR REPLACE FUNCTION private.can_see_product(p_product_id UUID, p_owner_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT
    NOT private.product_is_hidden(p_product_id)
    OR COALESCE(p_owner_id = auth.uid(), FALSE)
    OR public.is_staff()
    OR EXISTS (
      SELECT 1 FROM public.orders o
      LEFT JOIN public.deliveries d ON d.order_id = o.id
      WHERE o.product_id = p_product_id
        AND (o.acheteur_id = auth.uid() OR d.livreur_id = auth.uid())
    );
$$;

DROP POLICY IF EXISTS "Anyone can view products" ON public.products;
DROP POLICY IF EXISTS "Visible products" ON public.products;
CREATE POLICY "Visible products"
  ON public.products FOR SELECT
  USING (private.can_see_product(id, user_id));

-- Une annonce masquée ne peut pas être supprimée (puis recréée avec le même identifiant).
DROP POLICY IF EXISTS "Agriculteurs can delete own products" ON public.products;
CREATE POLICY "Agriculteurs can delete own products"
  ON public.products FOR DELETE
  USING (
    auth.uid() = user_id
    AND EXISTS (
      SELECT 1 FROM public.users u
      WHERE u.id = auth.uid() AND u.role = 'agriculteur'
    )
    AND NOT private.product_is_hidden(id)
  );

-- Ni nouvelle commande, ni confirmation sur une annonce masquée, quel que soit le chemin.
CREATE OR REPLACE FUNCTION public.block_hidden_product_orders()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF (TG_OP = 'INSERT' OR (NEW.statut = 'confirmee' AND OLD.statut IS DISTINCT FROM 'confirmee'))
    AND private.product_is_hidden(NEW.product_id) THEN
    RAISE EXCEPTION USING MESSAGE = 'Ce produit n’est plus disponible',
      ERRCODE = 'P0001', HINT = 'product_hidden';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS orders_block_hidden_product ON public.orders;
CREATE TRIGGER orders_block_hidden_product
  BEFORE INSERT OR UPDATE OF statut ON public.orders
  FOR EACH ROW EXECUTE FUNCTION public.block_hidden_product_orders();

CREATE OR REPLACE FUNCTION public.staff_set_product_hidden(
  p_product_id UUID,
  p_hidden BOOLEAN,
  p_reason TEXT DEFAULT NULL
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF NOT public.is_staff() THEN
    RAISE EXCEPTION USING MESSAGE = 'Réservé à l’équipe', ERRCODE = 'P0001', HINT = 'staff_only';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.products p WHERE p.id = p_product_id) THEN
    RAISE EXCEPTION USING MESSAGE = 'Annonce introuvable', ERRCODE = 'P0001', HINT = 'product_not_found';
  END IF;
  IF EXISTS (SELECT 1 FROM public.products p WHERE p.id = p_product_id AND p.user_id = auth.uid()) THEN
    RAISE EXCEPTION USING MESSAGE = 'Un membre de l’équipe ne décide pas pour sa propre annonce',
      ERRCODE = 'P0001', HINT = 'self_decision';
  END IF;
  IF p_hidden THEN
    IF NULLIF(BTRIM(p_reason), '') IS NULL THEN
      RAISE EXCEPTION USING MESSAGE = 'Indiquez le motif', ERRCODE = 'P0001', HINT = 'note_required';
    END IF;
    INSERT INTO public.product_moderation (product_id, motif, masque_par, masque_le)
    VALUES (p_product_id, LEFT(BTRIM(p_reason), 300), auth.uid(), NOW())
    ON CONFLICT (product_id) DO UPDATE
      SET motif = EXCLUDED.motif, masque_par = EXCLUDED.masque_par, masque_le = EXCLUDED.masque_le;
  ELSE
    DELETE FROM public.product_moderation WHERE product_id = p_product_id;
  END IF;
END;
$$;

-- Droits --------------------------------------------------------------------------------------
REVOKE ALL ON FUNCTION public.is_staff() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_staff() TO authenticated;
REVOKE ALL ON FUNCTION private.driver_is_verified(UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION private.driver_is_verified(UUID) TO service_role;
-- Évaluée dans la politique de lecture des livraisons (rôle de l'appelant).
REVOKE ALL ON FUNCTION private.i_am_verified_driver() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION private.i_am_verified_driver() TO authenticated;
REVOKE ALL ON FUNCTION public.accept_delivery(UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.accept_delivery(UUID) TO authenticated;
REVOKE ALL ON FUNCTION public.staff_cancel_driver_missions(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.staff_cancel_driver_missions(UUID) TO authenticated;
REVOKE ALL ON FUNCTION public.block_hidden_product_orders() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.my_driver_status() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.my_driver_status() TO authenticated;
REVOKE ALL ON FUNCTION public.enforce_verified_driver() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.available_missions() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.available_missions() TO authenticated;
REVOKE ALL ON FUNCTION public.staff_drivers() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.staff_drivers() TO authenticated;
REVOKE ALL ON FUNCTION public.staff_decide_driver(UUID, TEXT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.staff_decide_driver(UUID, TEXT, TEXT) TO authenticated;
-- Évaluées dans les politiques des produits, donc aussi pour les visiteurs (anon).
REVOKE ALL ON FUNCTION private.product_is_hidden(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION private.product_is_hidden(UUID) TO anon, authenticated, service_role;
REVOKE ALL ON FUNCTION private.can_see_product(UUID, UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION private.can_see_product(UUID, UUID) TO anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.staff_set_product_hidden(UUID, BOOLEAN, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.staff_set_product_hidden(UUID, BOOLEAN, TEXT) TO authenticated;

COMMIT;
