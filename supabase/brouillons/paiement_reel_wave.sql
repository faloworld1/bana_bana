-- BROUILLON EN PAUSE — NE PAS EXÉCUTER.
-- Écrit pour une intégration Wave directe, abandonnée au profit de PayDunya.
-- La logique (séquestre, sommes dues après livraison, remboursements) reste réutilisable :
-- adapter les fournisseurs ('paydunya') puis la placer dans supabase/migrations/ le moment venu.
-- Jamais essayée sur une base.

-- Paiement réel (Wave, puis Orange Money) avec séquestre et versements validés.
--
-- 1. L'acheteur paie la commande (produits + livraison) sur le compte marchand de la plateforme.
--    Chaque tentative est une ligne de `payments` ; seule une confirmation vérifiée par le
--    serveur (webhook signé ou lecture directe chez le fournisseur) place l'argent en séquestre.
-- 2. L'agriculteur ne peut confirmer qu'une commande payée (séquestre).
-- 3. Au code de livraison, le séquestre est libéré : les sommes dues à l'agriculteur et au
--    livreur entrent dans `payouts` (« à payer »). Un membre de l'équipe déclenche chaque
--    versement depuis le serveur ; rien ne part automatiquement.
-- 4. Une commande payée puis refusée, ou un double paiement, passe « à rembourser ».
--
-- Toutes les fonctions d'argent sont réservées au service_role (serveur FastAPI).
BEGIN;

-- Statuts de paiement d'une commande : ceux de la démo, plus le paiement réel.
ALTER TABLE public.orders DROP CONSTRAINT IF EXISTS orders_paiement_statut_check;
ALTER TABLE public.orders
  ADD CONSTRAINT orders_paiement_statut_check
  CHECK (paiement_statut IN (
    'legacy', 'non_paye',
    'escrowe_demo', 'libere_demo', 'rembourse_demo',
    'escrowe', 'libere', 'a_rembourser', 'rembourse'
  ));

-- Tentatives de paiement de l'acheteur.
CREATE TABLE public.payments (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  order_id UUID NOT NULL REFERENCES public.orders(id) ON DELETE RESTRICT,
  acheteur_id UUID NOT NULL REFERENCES public.users(id) ON DELETE RESTRICT,
  fournisseur TEXT NOT NULL CHECK (fournisseur IN ('wave', 'orange_money')),
  montant_xof BIGINT NOT NULL CHECK (montant_xof > 0),
  statut TEXT NOT NULL DEFAULT 'cree' CHECK (
    statut IN ('cree', 'ouvert', 'reussi', 'echoue', 'expire', 'a_rembourser', 'rembourse')
  ),
  reference_fournisseur TEXT,
  url_paiement TEXT,
  transaction_id TEXT,
  expire_le TIMESTAMPTZ,
  paye_le TIMESTAMPTZ,
  rembourse_le TIMESTAMPTZ,
  erreur TEXT CHECK (erreur IS NULL OR char_length(erreur) <= 200),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (fournisseur, reference_fournisseur)
);
CREATE INDEX idx_payments_order ON public.payments(order_id, created_at DESC);
CREATE INDEX idx_payments_refunds ON public.payments(statut) WHERE statut = 'a_rembourser';
ALTER TABLE public.payments ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.payments FROM PUBLIC, anon, authenticated;
-- L'acheteur lit l'état de ses paiements ; aucune écriture depuis le navigateur.
GRANT SELECT (id, order_id, acheteur_id, fournisseur, montant_xof, statut, paye_le, rembourse_le, created_at)
  ON TABLE public.payments TO authenticated;
GRANT ALL ON TABLE public.payments TO service_role;
CREATE POLICY "Buyers can view their own payments"
  ON public.payments FOR SELECT
  USING (acheteur_id = auth.uid());

-- Sommes dues à l'agriculteur et au livreur après livraison.
CREATE TABLE public.payouts (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  order_id UUID NOT NULL REFERENCES public.orders(id) ON DELETE RESTRICT,
  beneficiaire_id UUID NOT NULL REFERENCES public.users(id) ON DELETE RESTRICT,
  type TEXT NOT NULL CHECK (type IN ('agriculteur', 'livreur')),
  montant_xof BIGINT NOT NULL CHECK (montant_xof > 0),
  statut TEXT NOT NULL DEFAULT 'a_payer' CHECK (statut IN ('a_payer', 'en_cours', 'paye', 'echoue')),
  fournisseur TEXT CHECK (fournisseur IS NULL OR fournisseur IN ('wave', 'orange_money')),
  reference_fournisseur TEXT,
  -- Clé envoyée au fournisseur : rejouer la même demande ne paie jamais deux fois.
  cle_idempotence UUID NOT NULL DEFAULT uuid_generate_v4(),
  erreur TEXT CHECK (erreur IS NULL OR char_length(erreur) <= 200),
  valide_par UUID REFERENCES public.users(id) ON DELETE RESTRICT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  paye_le TIMESTAMPTZ,
  UNIQUE (order_id, type)
);
CREATE INDEX idx_payouts_todo ON public.payouts(statut, created_at) WHERE statut <> 'paye';
CREATE INDEX idx_payouts_beneficiary ON public.payouts(beneficiaire_id, created_at DESC);
ALTER TABLE public.payouts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.payouts FROM PUBLIC, anon, authenticated;
GRANT SELECT (id, order_id, beneficiaire_id, type, montant_xof, statut, created_at, paye_le)
  ON TABLE public.payouts TO authenticated;
GRANT ALL ON TABLE public.payouts TO service_role;
CREATE POLICY "Beneficiaries can view their own payouts"
  ON public.payouts FOR SELECT
  USING (beneficiaire_id = auth.uid());

-- Ouvre une tentative de paiement, ou rend celle qui est encore ouverte (même fournisseur).
CREATE OR REPLACE FUNCTION public.start_payment(
  p_buyer_id UUID,
  p_order_id UUID,
  p_provider TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_order RECORD;
  v_payment RECORD;
  v_amount BIGINT;
  v_attempts INTEGER;
BEGIN
  IF p_provider NOT IN ('wave', 'orange_money') THEN
    RAISE EXCEPTION USING MESSAGE = 'Moyen de paiement inconnu', HINT = 'unknown_provider';
  END IF;
  SELECT o.id, o.statut, o.paiement_statut, o.montant_produits, o.frais_livraison_xof
  INTO v_order
  FROM public.orders o
  WHERE o.id = p_order_id AND o.acheteur_id = p_buyer_id
  FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION USING MESSAGE = 'Commande introuvable', HINT = 'order_not_found';
  END IF;
  IF v_order.statut <> 'en_attente' OR v_order.paiement_statut <> 'non_paye' THEN
    RAISE EXCEPTION USING MESSAGE = 'Cette commande ne peut plus être payée', HINT = 'not_payable';
  END IF;

  v_amount := ROUND(v_order.montant_produits)::BIGINT + v_order.frais_livraison_xof;
  IF v_amount <= 0 THEN
    RAISE EXCEPTION USING MESSAGE = 'Montant invalide', HINT = 'invalid_amount';
  END IF;

  -- Une session encore valable plus de deux minutes est réutilisée (pas de double paiement).
  SELECT p.id, p.url_paiement, p.montant_xof INTO v_payment
  FROM public.payments p
  WHERE p.order_id = p_order_id
    AND p.fournisseur = p_provider
    AND p.statut = 'ouvert'
    AND p.montant_xof = v_amount
    AND p.expire_le > NOW() + INTERVAL '2 minutes'
  ORDER BY p.created_at DESC
  LIMIT 1;
  IF FOUND THEN
    RETURN jsonb_build_object(
      'id', v_payment.id, 'montant_xof', v_payment.montant_xof,
      'url_paiement', v_payment.url_paiement, 'reutilise', TRUE
    );
  END IF;

  SELECT COUNT(*) INTO v_attempts FROM public.payments p WHERE p.order_id = p_order_id;
  IF v_attempts >= 20 THEN
    RAISE EXCEPTION USING MESSAGE = 'Trop de tentatives de paiement pour cette commande',
      HINT = 'too_many_attempts';
  END IF;

  INSERT INTO public.payments (order_id, acheteur_id, fournisseur, montant_xof)
  VALUES (p_order_id, p_buyer_id, p_provider, v_amount)
  RETURNING id INTO v_payment;
  RETURN jsonb_build_object(
    'id', v_payment.id, 'montant_xof', v_amount, 'url_paiement', NULL, 'reutilise', FALSE
  );
END;
$$;

-- Enregistre la session créée chez le fournisseur.
CREATE OR REPLACE FUNCTION public.payment_session_opened(
  p_payment_id UUID,
  p_reference TEXT,
  p_url TEXT,
  p_expires_at TIMESTAMPTZ
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  UPDATE public.payments
  SET statut = 'ouvert', reference_fournisseur = p_reference, url_paiement = p_url,
      expire_le = p_expires_at, updated_at = NOW()
  WHERE id = p_payment_id AND statut = 'cree';
  IF NOT FOUND THEN
    RAISE EXCEPTION USING MESSAGE = 'Tentative de paiement introuvable', HINT = 'payment_not_found';
  END IF;
END;
$$;

-- Une tentative qui n'a pas abouti (session impossible à créer, expirée ou annulée).
CREATE OR REPLACE FUNCTION public.close_payment(
  p_payment_id UUID,
  p_status TEXT,
  p_error TEXT DEFAULT NULL
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF p_status NOT IN ('echoue', 'expire') THEN
    RAISE EXCEPTION USING MESSAGE = 'Statut de clôture invalide', HINT = 'invalid_status';
  END IF;
  UPDATE public.payments
  SET statut = p_status, erreur = LEFT(p_error, 200), updated_at = NOW()
  WHERE id = p_payment_id AND statut IN ('cree', 'ouvert');
END;
$$;

-- Paiement confirmé par le fournisseur (webhook vérifié ou lecture de la session).
-- Idempotent : une deuxième confirmation de la même session ne change rien.
CREATE OR REPLACE FUNCTION public.confirm_payment(
  p_provider TEXT,
  p_reference TEXT,
  p_amount_xof BIGINT,
  p_transaction_id TEXT
)
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_payment RECORD;
  v_order RECORD;
BEGIN
  SELECT p.id, p.order_id, p.statut, p.montant_xof INTO v_payment
  FROM public.payments p
  WHERE p.fournisseur = p_provider AND p.reference_fournisseur = p_reference
  FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION USING MESSAGE = 'Paiement inconnu', HINT = 'payment_not_found';
  END IF;
  IF v_payment.statut IN ('reussi', 'a_rembourser', 'rembourse') THEN
    RETURN 'deja_confirme';
  END IF;
  IF p_amount_xof IS DISTINCT FROM v_payment.montant_xof THEN
    UPDATE public.payments
    SET erreur = 'Montant reçu différent du montant attendu', updated_at = NOW()
    WHERE id = v_payment.id;
    RAISE EXCEPTION USING MESSAGE = 'Montant payé incorrect', HINT = 'amount_mismatch';
  END IF;

  SELECT o.statut, o.paiement_statut INTO v_order
  FROM public.orders o WHERE o.id = v_payment.order_id
  FOR UPDATE;

  IF v_order.statut = 'en_attente' AND v_order.paiement_statut = 'non_paye' THEN
    UPDATE public.payments
    SET statut = 'reussi', transaction_id = p_transaction_id, paye_le = NOW(),
        erreur = NULL, updated_at = NOW()
    WHERE id = v_payment.id;
    UPDATE public.orders SET paiement_statut = 'escrowe' WHERE id = v_payment.order_id;
    RETURN 'escrowe';
  END IF;

  -- Commande annulée entre-temps, ou déjà payée par une autre session : à rembourser.
  UPDATE public.payments
  SET statut = 'a_rembourser', transaction_id = p_transaction_id, paye_le = NOW(),
      updated_at = NOW()
  WHERE id = v_payment.id;
  RETURN 'a_rembourser';
END;
$$;

-- Le séquestre est libéré au code de livraison : démo (portefeuille fictif) ou réel (versements).
CREATE OR REPLACE FUNCTION public.release_demo_escrow(p_order_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_payment_status TEXT;
  v_products NUMERIC(10, 2);
  v_delivery_fee BIGINT;
  v_farmer_id UUID;
  v_driver_id UUID;
  v_products_xof BIGINT;
  v_commission_xof BIGINT;
BEGIN
  SELECT o.paiement_statut, o.montant_produits, o.frais_livraison_xof,
         p.user_id, d.livreur_id
  INTO v_payment_status, v_products, v_delivery_fee, v_farmer_id, v_driver_id
  FROM public.orders o
  JOIN public.products p ON p.id = o.product_id
  JOIN public.deliveries d ON d.order_id = o.id
  WHERE o.id = p_order_id
  FOR UPDATE OF o;

  IF NOT FOUND THEN
    RAISE EXCEPTION USING MESSAGE = 'Commande ou livraison introuvable';
  END IF;
  IF v_payment_status = 'legacy' THEN
    RETURN;
  END IF;
  IF v_payment_status NOT IN ('escrowe_demo', 'escrowe') OR v_driver_id IS NULL THEN
    RAISE EXCEPTION USING MESSAGE = 'Le séquestre ne peut pas être libéré';
  END IF;

  v_products_xof := ROUND(v_products)::BIGINT;
  v_commission_xof := ROUND(v_products_xof * 0.05)::BIGINT;
  INSERT INTO public.wallet_ledger (order_id, owner_id, entry_type, amount_xof)
  VALUES (p_order_id, v_farmer_id, 'farmer_credit', v_products_xof - v_commission_xof);
  IF v_delivery_fee > 0 THEN
    INSERT INTO public.wallet_ledger (order_id, owner_id, entry_type, amount_xof)
    VALUES (p_order_id, v_driver_id, 'driver_credit', v_delivery_fee);
  END IF;
  IF v_commission_xof > 0 THEN
    INSERT INTO public.wallet_ledger (order_id, owner_id, entry_type, amount_xof)
    VALUES (p_order_id, NULL, 'platform_commission', v_commission_xof);
  END IF;

  IF v_payment_status = 'escrowe_demo' THEN
    UPDATE public.orders SET paiement_statut = 'libere_demo' WHERE id = p_order_id;
    RETURN;
  END IF;

  -- Paiement réel : les sommes dues attendent la validation d'un membre de l'équipe.
  INSERT INTO public.payouts (order_id, beneficiaire_id, type, montant_xof)
  VALUES (p_order_id, v_farmer_id, 'agriculteur', v_products_xof - v_commission_xof);
  IF v_delivery_fee > 0 THEN
    INSERT INTO public.payouts (order_id, beneficiaire_id, type, montant_xof)
    VALUES (p_order_id, v_driver_id, 'livreur', v_delivery_fee);
  END IF;
  UPDATE public.orders SET paiement_statut = 'libere' WHERE id = p_order_id;
END;
$$;

-- Confirmation par l'agriculteur : seulement une commande payée.
CREATE OR REPLACE FUNCTION public.confirm_order(p_order_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_role public.user_role;
  v_stock NUMERIC(10, 2);
  v_quantity NUMERIC(10, 2);
  v_payment_status TEXT;
BEGIN
  SELECT u.role INTO v_role FROM public.users u WHERE u.id = auth.uid();
  IF v_role IS DISTINCT FROM 'agriculteur'::public.user_role THEN
    RAISE EXCEPTION USING MESSAGE = 'Seul un agriculteur peut confirmer une commande';
  END IF;
  SELECT p.quantite, o.quantite, o.paiement_statut
  INTO v_stock, v_quantity, v_payment_status
  FROM public.orders o
  JOIN public.products p ON p.id = o.product_id
  WHERE o.id = p_order_id
    AND o.statut = 'en_attente'
    AND p.user_id = auth.uid()
  FOR UPDATE OF o, p;
  IF NOT FOUND THEN
    RAISE EXCEPTION USING MESSAGE = 'Commande introuvable ou déjà traitée';
  END IF;
  IF v_payment_status NOT IN ('escrowe', 'escrowe_demo', 'legacy') THEN
    RAISE EXCEPTION USING MESSAGE = 'Le paiement doit être placé en séquestre avant confirmation';
  END IF;
  IF v_stock < v_quantity THEN
    RAISE EXCEPTION USING MESSAGE = 'Stock insuffisant pour confirmer cette commande';
  END IF;
  UPDATE public.orders SET statut = 'confirmee' WHERE id = p_order_id;
END;
$$;

-- Refus par l'agriculteur : un paiement réel en séquestre passe « à rembourser ».
CREATE OR REPLACE FUNCTION public.refuse_order(p_order_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_role public.user_role;
  v_payment_status TEXT;
BEGIN
  SELECT u.role INTO v_role FROM public.users u WHERE u.id = auth.uid();
  IF v_role IS DISTINCT FROM 'agriculteur'::public.user_role THEN
    RAISE EXCEPTION USING MESSAGE = 'Seul un agriculteur peut refuser une commande';
  END IF;

  SELECT o.paiement_statut INTO v_payment_status
  FROM public.orders o
  JOIN public.products p ON p.id = o.product_id
  WHERE o.id = p_order_id
    AND o.statut = 'en_attente'
    AND p.user_id = auth.uid()
  FOR UPDATE OF o;
  IF NOT FOUND THEN
    RAISE EXCEPTION USING MESSAGE = 'Commande introuvable ou déjà traitée';
  END IF;

  UPDATE public.orders
  SET statut = 'annulee',
      paiement_statut = CASE
        WHEN v_payment_status = 'escrowe_demo' THEN 'rembourse_demo'
        WHEN v_payment_status = 'escrowe' THEN 'a_rembourser'
        ELSE v_payment_status
      END
  WHERE id = p_order_id;
  IF v_payment_status = 'escrowe' THEN
    UPDATE public.payments
    SET statut = 'a_rembourser', updated_at = NOW()
    WHERE order_id = p_order_id AND statut = 'reussi';
  END IF;
END;
$$;

-- Remboursement fait chez le fournisseur.
CREATE OR REPLACE FUNCTION public.payment_refunded(p_payment_id UUID)
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_order_id UUID;
  v_status TEXT;
BEGIN
  SELECT p.order_id, p.statut INTO v_order_id, v_status
  FROM public.payments p WHERE p.id = p_payment_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION USING MESSAGE = 'Paiement introuvable', HINT = 'payment_not_found';
  END IF;
  IF v_status = 'rembourse' THEN
    RETURN 'deja_rembourse';
  END IF;
  IF v_status <> 'a_rembourser' THEN
    RAISE EXCEPTION USING MESSAGE = 'Ce paiement n’est pas à rembourser', HINT = 'not_refundable';
  END IF;
  UPDATE public.payments
  SET statut = 'rembourse', rembourse_le = NOW(), updated_at = NOW()
  WHERE id = p_payment_id;
  UPDATE public.orders SET paiement_statut = 'rembourse'
  WHERE id = v_order_id AND paiement_statut = 'a_rembourser';
  RETURN 'rembourse';
END;
$$;

-- Un membre de l'équipe prend un versement en charge. Renvoie de quoi l'envoyer.
-- Après un échec, une nouvelle clé d'idempotence est tirée (nouvelle demande) ;
-- pendant « en_cours », la même clé est rendue (rejouer ne paie pas deux fois).
CREATE OR REPLACE FUNCTION public.claim_payout(p_payout_id UUID, p_admin_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_payout RECORD;
BEGIN
  SELECT po.id, po.statut, po.montant_xof, po.cle_idempotence, po.reference_fournisseur,
         u.nom, u.telephone
  INTO v_payout
  FROM public.payouts po
  JOIN public.users u ON u.id = po.beneficiaire_id
  WHERE po.id = p_payout_id
  FOR UPDATE OF po;
  IF NOT FOUND THEN
    RAISE EXCEPTION USING MESSAGE = 'Versement introuvable', HINT = 'payout_not_found';
  END IF;
  IF v_payout.statut = 'paye' THEN
    RAISE EXCEPTION USING MESSAGE = 'Versement déjà payé', HINT = 'already_paid';
  END IF;
  IF v_payout.statut = 'echoue' THEN
    v_payout.cle_idempotence := uuid_generate_v4();
    v_payout.reference_fournisseur := NULL;
  END IF;
  UPDATE public.payouts
  SET statut = 'en_cours', valide_par = p_admin_id, cle_idempotence = v_payout.cle_idempotence,
      reference_fournisseur = v_payout.reference_fournisseur, erreur = NULL, updated_at = NOW()
  WHERE id = p_payout_id;
  RETURN jsonb_build_object(
    'id', v_payout.id, 'montant_xof', v_payout.montant_xof,
    'cle_idempotence', v_payout.cle_idempotence,
    'reference_fournisseur', v_payout.reference_fournisseur,
    'nom', v_payout.nom, 'telephone', v_payout.telephone
  );
END;
$$;

-- Résultat d'un versement chez le fournisseur.
CREATE OR REPLACE FUNCTION public.finish_payout(
  p_payout_id UUID,
  p_status TEXT,
  p_provider TEXT,
  p_reference TEXT,
  p_error TEXT DEFAULT NULL
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF p_status NOT IN ('en_cours', 'paye', 'echoue') THEN
    RAISE EXCEPTION USING MESSAGE = 'Statut de versement invalide', HINT = 'invalid_status';
  END IF;
  UPDATE public.payouts
  SET statut = p_status,
      fournisseur = COALESCE(p_provider, fournisseur),
      reference_fournisseur = COALESCE(p_reference, reference_fournisseur),
      erreur = LEFT(p_error, 200),
      paye_le = CASE WHEN p_status = 'paye' THEN NOW() ELSE paye_le END,
      updated_at = NOW()
  WHERE id = p_payout_id AND statut = 'en_cours';
  IF NOT FOUND THEN
    RAISE EXCEPTION USING MESSAGE = 'Versement non pris en charge', HINT = 'payout_not_claimed';
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.start_payment(UUID, UUID, TEXT) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.payment_session_opened(UUID, TEXT, TEXT, TIMESTAMPTZ)
  FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.close_payment(UUID, TEXT, TEXT) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.confirm_payment(TEXT, TEXT, BIGINT, TEXT) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.payment_refunded(UUID) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.claim_payout(UUID, UUID) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.finish_payout(UUID, TEXT, TEXT, TEXT, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.start_payment(UUID, UUID, TEXT) TO service_role;
GRANT EXECUTE ON FUNCTION public.payment_session_opened(UUID, TEXT, TEXT, TIMESTAMPTZ) TO service_role;
GRANT EXECUTE ON FUNCTION public.close_payment(UUID, TEXT, TEXT) TO service_role;
GRANT EXECUTE ON FUNCTION public.confirm_payment(TEXT, TEXT, BIGINT, TEXT) TO service_role;
GRANT EXECUTE ON FUNCTION public.payment_refunded(UUID) TO service_role;
GRANT EXECUTE ON FUNCTION public.claim_payout(UUID, UUID) TO service_role;
GRANT EXECUTE ON FUNCTION public.finish_payout(UUID, TEXT, TEXT, TEXT, TEXT) TO service_role;

REVOKE ALL ON FUNCTION public.release_demo_escrow(UUID)
  FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.confirm_order(UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.confirm_order(UUID) TO authenticated;
REVOKE ALL ON FUNCTION public.refuse_order(UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.refuse_order(UUID) TO authenticated;

COMMIT;
