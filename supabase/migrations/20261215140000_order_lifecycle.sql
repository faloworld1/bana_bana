-- Cycle de vie des commandes : annulation par l'acheteur, délais, numéros de téléphone, litiges.
--
-- - Téléphone : ramené au format +221XXXXXXXXX à l'inscription et à chaque modification
--   (mobiles 70 à 78, fixes 33 à 39) ; un numéro invalide est refusé. Même règle que lib/phone.ts.
-- - Annulation : l'acheteur peut annuler tant que l'agriculteur n'a pas confirmé.
-- - Délais (expire_stale_orders) : sans réponse de l'agriculteur en 48 h, ou sans livreur 72 h
--   après la confirmation, la commande est annulée (stock rendu, paiement simulé remboursé).
--   À lancer régulièrement : pg_cron (voir README) ou bouton de l'espace équipe.
-- - Litiges : l'acheteur signale un problème dans les 72 h qui suivent la livraison ;
--   l'équipe le traite depuis /equipe.
BEGIN;

-- 1. Téléphone --------------------------------------------------------------------------------
-- Rend le numéro normalisé, ou NULL s'il est vide ou invalide.
CREATE OR REPLACE FUNCTION public.try_normalize_sn_phone(p_input TEXT)
RETURNS TEXT
LANGUAGE plpgsql
IMMUTABLE
SET search_path = ''
AS $$
DECLARE
  -- Blancs collés depuis un autre logiciel (insécables, tabulation) : comme une espace (lib/phone.ts).
  v TEXT := BTRIM(regexp_replace(COALESCE(p_input, ''), E'[\\u00A0\\u202F\\u2009\\t\\r\\n]', ' ', 'g'));
BEGIN
  IF v = '' OR v ~ '[^0-9 .()+/-]' THEN
    RETURN NULL;
  END IF;
  v := regexp_replace(v, '[ .()/-]', '', 'g');
  IF left(v, 1) = '+' THEN
    v := substr(v, 2);
  ELSIF left(v, 2) = '00' THEN
    v := substr(v, 3);
  ELSIF length(v) = 9 THEN
    v := '221' || v;
  END IF;
  v := '+' || v;
  IF v ~ '^\+221(7[0-8]|3[3-9])[0-9]{7}$' THEN
    RETURN v;
  END IF;
  RETURN NULL;
END;
$$;

CREATE OR REPLACE FUNCTION public.normalize_user_phone()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = ''
AS $$
DECLARE
  v_phone TEXT;
BEGIN
  IF NULLIF(BTRIM(NEW.telephone), '') IS NULL THEN
    -- Livreur et agriculteur doivent rester joignables (missions, équipe) : pas d'effacement.
    IF TG_OP = 'UPDATE' AND OLD.telephone IS NOT NULL
      AND NEW.role IN ('livreur'::public.user_role, 'agriculteur'::public.user_role) THEN
      RAISE EXCEPTION USING MESSAGE = 'Un numéro de téléphone est obligatoire pour ce compte',
        ERRCODE = 'P0001', HINT = 'phone_required';
    END IF;
    NEW.telephone := NULL;
    RETURN NEW;
  END IF;
  v_phone := public.try_normalize_sn_phone(NEW.telephone);
  IF v_phone IS NULL THEN
    RAISE EXCEPTION USING MESSAGE = 'Numéro de téléphone sénégalais invalide',
      ERRCODE = 'P0001', HINT = 'invalid_phone';
  END IF;
  NEW.telephone := v_phone;
  RETURN NEW;
END;
$$;

-- Numéros déjà saisis : normalisés quand c'est possible, laissés tels quels sinon.
UPDATE public.users
SET telephone = public.try_normalize_sn_phone(telephone)
WHERE public.try_normalize_sn_phone(telephone) IS NOT NULL
  AND telephone IS DISTINCT FROM public.try_normalize_sn_phone(telephone);

DROP TRIGGER IF EXISTS users_normalize_phone ON public.users;
CREATE TRIGGER users_normalize_phone
  BEFORE INSERT OR UPDATE OF telephone ON public.users
  FOR EACH ROW EXECUTE FUNCTION public.normalize_user_phone();

-- Pas de contrainte CHECK : même « NOT VALID », elle s'appliquerait à toute modification de la
-- ligne et bloquerait un ancien compte au numéro invalide (changement de nom, de commune…).
-- Le déclencheur suffit : tout nouveau numéro, ou numéro modifié, est vérifié.

-- 2. Annulation par l'acheteur ---------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.cancel_order(p_order_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_payment_status TEXT;
BEGIN
  SELECT o.paiement_statut INTO v_payment_status
  FROM public.orders o
  WHERE o.id = p_order_id AND o.acheteur_id = auth.uid() AND o.statut = 'en_attente'
  FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION USING MESSAGE = 'Commande introuvable ou déjà confirmée',
      ERRCODE = 'P0001', HINT = 'not_cancellable';
  END IF;
  UPDATE public.orders
  SET statut = 'annulee',
      paiement_statut = CASE WHEN v_payment_status = 'escrowe_demo' THEN 'rembourse_demo'
                             ELSE v_payment_status END
  WHERE id = p_order_id;
END;
$$;

-- 3. Délais -----------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.expire_stale_orders()
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_pending INTEGER := 0;
  v_unassigned INTEGER := 0;
  r RECORD;
BEGIN
  -- Commandes jamais confirmées par l'agriculteur (aucun stock réservé).
  WITH expired AS (
    UPDATE public.orders o
    SET statut = 'annulee',
        paiement_statut = CASE WHEN o.paiement_statut = 'escrowe_demo' THEN 'rembourse_demo'
                               ELSE o.paiement_statut END
    WHERE o.statut = 'en_attente' AND o.created_at < NOW() - INTERVAL '48 hours'
    RETURNING o.id
  )
  SELECT COUNT(*) INTO v_pending FROM expired;

  -- Commandes confirmées restées sans livreur : stock rendu à l'agriculteur. Le délai part de la
  -- dernière remise en libre (updated_at : une mission rendue par un livreur refusé repart à zéro).
  -- Chaque commande est traitée à part : une erreur sur l'une ne bloque pas toutes les autres.
  FOR r IN
    SELECT o.id AS order_id, o.product_id, o.quantite, d.id AS delivery_id
    FROM public.orders o
    JOIN public.deliveries d ON d.order_id = o.id
    WHERE o.statut = 'confirmee'
      AND d.statut = 'disponible' AND d.livreur_id IS NULL
      AND GREATEST(d.created_at, COALESCE(d.updated_at, d.created_at)) < NOW() - INTERVAL '72 hours'
    FOR UPDATE OF o, d SKIP LOCKED
  LOOP
    BEGIN
      UPDATE public.deliveries SET statut = 'annulee' WHERE id = r.delivery_id;
      UPDATE public.orders
      SET statut = 'annulee',
          paiement_statut = CASE WHEN paiement_statut = 'escrowe_demo' THEN 'rembourse_demo'
                                 ELSE paiement_statut END
      WHERE id = r.order_id;
      UPDATE public.products
      SET quantite = LEAST(quantite + r.quantite, 99999999.99),
          statut = CASE WHEN statut = 'epuise'::public.product_status
                        THEN 'disponible'::public.product_status ELSE statut END
      WHERE id = r.product_id;
      v_unassigned := v_unassigned + 1;
    EXCEPTION WHEN OTHERS THEN
      RAISE WARNING 'expire_stale_orders : commande % ignorée (%)', r.order_id, SQLERRM;
    END;
  END LOOP;

  RETURN jsonb_build_object('sans_reponse', v_pending, 'sans_livreur', v_unassigned);
END;
$$;

-- Même opération, déclenchée depuis l'espace équipe.
CREATE OR REPLACE FUNCTION public.staff_expire_stale_orders()
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF NOT public.is_staff() THEN
    RAISE EXCEPTION USING MESSAGE = 'Réservé à l’équipe', ERRCODE = 'P0001', HINT = 'staff_only';
  END IF;
  RETURN public.expire_stale_orders();
END;
$$;

-- 4. Litiges ----------------------------------------------------------------------------------
CREATE TABLE public.order_issues (
  order_id UUID PRIMARY KEY REFERENCES public.orders(id) ON DELETE CASCADE,
  acheteur_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  motif TEXT NOT NULL CHECK (motif IN ('qualite', 'quantite', 'autre')),
  description TEXT CHECK (description IS NULL OR char_length(description) <= 1000),
  statut TEXT NOT NULL DEFAULT 'ouvert' CHECK (statut IN ('ouvert', 'resolu')),
  resolution TEXT CHECK (resolution IS NULL OR char_length(resolution) <= 1000),
  resolu_par UUID REFERENCES public.users(id) ON DELETE SET NULL,
  resolu_le TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE public.order_issues ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.order_issues FROM PUBLIC, anon, authenticated;
GRANT SELECT (order_id, motif, description, statut, resolution, resolu_le, created_at)
  ON TABLE public.order_issues TO authenticated;
GRANT ALL ON TABLE public.order_issues TO service_role;
-- L'acheteur et l'agriculteur concernés voient le signalement et sa résolution.
CREATE POLICY "Parties can view their order issues"
  ON public.order_issues FOR SELECT
  USING (
    acheteur_id = auth.uid()
    OR public.is_staff()
    OR EXISTS (
      SELECT 1 FROM public.orders o
      JOIN public.products p ON p.id = o.product_id
      WHERE o.id = order_issues.order_id AND p.user_id = auth.uid()
    )
  );

CREATE OR REPLACE FUNCTION public.report_order_issue(
  p_order_id UUID,
  p_motif TEXT,
  p_description TEXT DEFAULT NULL
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_delivered_at TIMESTAMPTZ;
BEGIN
  IF p_motif NOT IN ('qualite', 'quantite', 'autre') THEN
    RAISE EXCEPTION USING MESSAGE = 'Motif inconnu', ERRCODE = 'P0001', HINT = 'invalid_reason';
  END IF;
  -- Anciennes livraisons sans date : on prend la dernière mise à jour de la commande.
  SELECT COALESCE(d.date_livraison, o.updated_at) INTO v_delivered_at
  FROM public.orders o
  JOIN public.deliveries d ON d.order_id = o.id
  WHERE o.id = p_order_id AND o.acheteur_id = auth.uid() AND o.statut = 'livree';
  IF NOT FOUND THEN
    RAISE EXCEPTION USING MESSAGE = 'Commande introuvable ou pas encore livrée',
      ERRCODE = 'P0001', HINT = 'not_delivered';
  END IF;
  IF v_delivered_at IS NULL OR v_delivered_at < NOW() - INTERVAL '72 hours' THEN
    RAISE EXCEPTION USING MESSAGE = 'Le délai de 72 heures pour signaler un problème est passé',
      ERRCODE = 'P0001', HINT = 'too_late';
  END IF;
  INSERT INTO public.order_issues (order_id, acheteur_id, motif, description)
  VALUES (p_order_id, auth.uid(), p_motif, NULLIF(LEFT(BTRIM(p_description), 1000), ''))
  ON CONFLICT (order_id) DO NOTHING;
  IF NOT FOUND THEN
    RAISE EXCEPTION USING MESSAGE = 'Un problème a déjà été signalé pour cette commande',
      ERRCODE = 'P0001', HINT = 'already_reported';
  END IF;
END;
$$;

-- Signalements pour l'équipe, avec de quoi appeler les trois personnes.
CREATE OR REPLACE FUNCTION public.staff_issues()
RETURNS TABLE (
  order_id UUID,
  motif TEXT,
  description TEXT,
  statut TEXT,
  resolution TEXT,
  created_at TIMESTAMPTZ,
  resolu_le TIMESTAMPTZ,
  produit TEXT,
  quantite NUMERIC,
  prix_total NUMERIC,
  acheteur_nom TEXT,
  acheteur_telephone TEXT,
  agriculteur_nom TEXT,
  agriculteur_telephone TEXT,
  livreur_nom TEXT,
  livreur_telephone TEXT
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
  SELECT i.order_id, i.motif, i.description, i.statut, i.resolution, i.created_at, i.resolu_le,
         p.nom::TEXT, o.quantite::NUMERIC, o.prix_total::NUMERIC,
         b.nom::TEXT, b.telephone::TEXT, f.nom::TEXT, f.telephone::TEXT,
         l.nom::TEXT, l.telephone::TEXT
  FROM public.order_issues i
  JOIN public.orders o ON o.id = i.order_id
  JOIN public.products p ON p.id = o.product_id
  JOIN public.users b ON b.id = o.acheteur_id
  JOIN public.users f ON f.id = p.user_id
  LEFT JOIN public.deliveries d ON d.order_id = o.id
  LEFT JOIN public.users l ON l.id = d.livreur_id
  ORDER BY (i.statut = 'ouvert') DESC, i.created_at DESC
  LIMIT 300;
END;
$$;

CREATE OR REPLACE FUNCTION public.staff_resolve_issue(p_order_id UUID, p_resolution TEXT)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF NOT public.is_staff() THEN
    RAISE EXCEPTION USING MESSAGE = 'Réservé à l’équipe', ERRCODE = 'P0001', HINT = 'staff_only';
  END IF;
  IF NULLIF(BTRIM(p_resolution), '') IS NULL THEN
    RAISE EXCEPTION USING MESSAGE = 'Décrivez la solution', ERRCODE = 'P0001', HINT = 'note_required';
  END IF;
  -- Un membre de l'équipe ne clôt pas un litige où il est acheteur, agriculteur ou livreur.
  IF EXISTS (
    SELECT 1 FROM public.orders o
    JOIN public.products p ON p.id = o.product_id
    LEFT JOIN public.deliveries d ON d.order_id = o.id
    WHERE o.id = p_order_id
      AND auth.uid() IN (o.acheteur_id, p.user_id, d.livreur_id)
  ) THEN
    RAISE EXCEPTION USING MESSAGE = 'Un membre de l’équipe ne traite pas un litige qui le concerne',
      ERRCODE = 'P0001', HINT = 'self_decision';
  END IF;
  UPDATE public.order_issues
  SET statut = 'resolu', resolution = LEFT(BTRIM(p_resolution), 1000),
      resolu_par = auth.uid(), resolu_le = NOW()
  WHERE order_id = p_order_id AND statut = 'ouvert';
  IF NOT FOUND THEN
    RAISE EXCEPTION USING MESSAGE = 'Signalement introuvable ou déjà résolu',
      ERRCODE = 'P0001', HINT = 'issue_not_found';
  END IF;
END;
$$;

-- Droits --------------------------------------------------------------------------------------
REVOKE ALL ON FUNCTION public.try_normalize_sn_phone(TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.try_normalize_sn_phone(TEXT) TO anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.normalize_user_phone() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.cancel_order(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.cancel_order(UUID) TO authenticated;
REVOKE ALL ON FUNCTION public.expire_stale_orders() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.expire_stale_orders() TO service_role;
REVOKE ALL ON FUNCTION public.staff_expire_stale_orders() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.staff_expire_stale_orders() TO authenticated;
REVOKE ALL ON FUNCTION public.report_order_issue(UUID, TEXT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.report_order_issue(UUID, TEXT, TEXT) TO authenticated;
REVOKE ALL ON FUNCTION public.staff_issues() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.staff_issues() TO authenticated;
REVOKE ALL ON FUNCTION public.staff_resolve_issue(UUID, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.staff_resolve_issue(UUID, TEXT) TO authenticated;

COMMIT;
