BEGIN;

CREATE TABLE public.farmer_locations (
  user_id UUID PRIMARY KEY REFERENCES public.users(id) ON DELETE CASCADE,
  latitude DOUBLE PRECISION NOT NULL CHECK (latitude BETWEEN -90 AND 90),
  longitude DOUBLE PRECISION NOT NULL CHECK (longitude BETWEEN -180 AND 180),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE public.farmer_locations ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.farmer_locations FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON TABLE public.farmer_locations TO authenticated;
GRANT ALL ON TABLE public.farmer_locations TO service_role;
CREATE POLICY "Farmers can manage their own location"
  ON public.farmer_locations FOR ALL
  USING (
    auth.uid() = user_id
    AND EXISTS (
      SELECT 1 FROM public.users u
      WHERE u.id = auth.uid() AND u.role = 'agriculteur'
    )
  )
  WITH CHECK (
    auth.uid() = user_id
    AND EXISTS (
      SELECT 1 FROM public.users u
      WHERE u.id = auth.uid() AND u.role = 'agriculteur'
    )
  );

ALTER TABLE public.orders
  ADD COLUMN montant_produits NUMERIC(10, 2),
  ADD COLUMN frais_livraison_xof BIGINT NOT NULL DEFAULT 0
    CHECK (frais_livraison_xof >= 0),
  ADD COLUMN distance_livraison_m INTEGER
    CHECK (distance_livraison_m IS NULL OR distance_livraison_m BETWEEN 1 AND 2000000),
  ADD COLUMN livraison_latitude DOUBLE PRECISION
    CHECK (livraison_latitude IS NULL OR livraison_latitude BETWEEN -90 AND 90),
  ADD COLUMN livraison_longitude DOUBLE PRECISION
    CHECK (livraison_longitude IS NULL OR livraison_longitude BETWEEN -180 AND 180),
  ADD COLUMN paiement_statut TEXT NOT NULL DEFAULT 'legacy'
    CHECK (paiement_statut IN ('legacy', 'non_paye', 'escrowe_demo', 'libere_demo'));

UPDATE public.orders SET montant_produits = prix_total WHERE montant_produits IS NULL;
ALTER TABLE public.orders ALTER COLUMN montant_produits SET NOT NULL;
ALTER TABLE public.orders ALTER COLUMN montant_produits SET DEFAULT 0;

CREATE TABLE public.wallet_ledger (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  order_id UUID NOT NULL REFERENCES public.orders(id) ON DELETE RESTRICT,
  owner_id UUID REFERENCES public.users(id) ON DELETE RESTRICT,
  entry_type TEXT NOT NULL CHECK (
    entry_type IN ('farmer_credit', 'driver_credit', 'platform_commission')
  ),
  amount_xof BIGINT NOT NULL CHECK (amount_xof > 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (order_id, entry_type),
  CHECK (
    (entry_type = 'platform_commission' AND owner_id IS NULL)
    OR (entry_type <> 'platform_commission' AND owner_id IS NOT NULL)
  )
);
CREATE INDEX idx_wallet_ledger_owner_created
  ON public.wallet_ledger(owner_id, created_at DESC);
ALTER TABLE public.wallet_ledger ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.wallet_ledger FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.wallet_ledger TO authenticated;
GRANT ALL ON TABLE public.wallet_ledger TO service_role;
CREATE POLICY "Users can view their own wallet entries"
  ON public.wallet_ledger FOR SELECT
  USING (owner_id = auth.uid());

CREATE OR REPLACE FUNCTION public.place_order_with_delivery_quote(
  p_buyer_id UUID,
  p_product_id UUID,
  p_quantite NUMERIC,
  p_adresse_livraison TEXT,
  p_notes TEXT,
  p_delivery_latitude DOUBLE PRECISION,
  p_delivery_longitude DOUBLE PRECISION,
  p_distance_meters INTEGER,
  p_delivery_fee_xof BIGINT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_buyer_role public.user_role;
  v_price NUMERIC(10, 2);
  v_stock NUMERIC(10, 2);
  v_products NUMERIC;
  v_total NUMERIC;
  v_expected_fee BIGINT;
  v_order_id UUID;
BEGIN
  SELECT u.role INTO v_buyer_role
  FROM public.users u WHERE u.id = p_buyer_id;
  IF v_buyer_role IS DISTINCT FROM 'acheteur'::public.user_role THEN
    RAISE EXCEPTION USING MESSAGE = 'Seul un acheteur peut passer commande';
  END IF;
  IF p_quantite IS NULL OR p_quantite <= 0 OR p_quantite > 99999999.99
    OR p_quantite <> ROUND(p_quantite, 2) THEN
    RAISE EXCEPTION USING MESSAGE = 'La quantité demandée est invalide';
  END IF;
  IF p_adresse_livraison IS NULL OR LENGTH(BTRIM(p_adresse_livraison)) = 0
    OR LENGTH(p_adresse_livraison) > 500 THEN
    RAISE EXCEPTION USING MESSAGE = 'L’adresse de livraison est invalide';
  END IF;
  IF p_notes IS NOT NULL AND LENGTH(p_notes) > 2000 THEN
    RAISE EXCEPTION USING MESSAGE = 'Les notes dépassent la longueur autorisée';
  END IF;
  IF p_delivery_latitude IS NULL OR p_delivery_latitude NOT BETWEEN -90 AND 90
    OR p_delivery_longitude IS NULL OR p_delivery_longitude NOT BETWEEN -180 AND 180
    OR p_distance_meters IS NULL OR p_distance_meters NOT BETWEEN 1 AND 2000000 THEN
    RAISE EXCEPTION USING MESSAGE = 'La position de livraison est invalide';
  END IF;

  v_expected_fee := ROUND(500 + p_distance_meters::NUMERIC / 1000 * 100 + p_quantite * 100);
  IF p_delivery_fee_xof IS DISTINCT FROM v_expected_fee THEN
    RAISE EXCEPTION USING MESSAGE = 'Les frais de livraison sont invalides';
  END IF;

  SELECT p.prix_kg, p.quantite INTO v_price, v_stock
  FROM public.products p
  WHERE p.id = p_product_id AND p.statut = 'disponible'
  FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION USING MESSAGE = 'Ce produit n’est plus disponible';
  END IF;
  IF p_quantite > v_stock THEN
    RAISE EXCEPTION USING MESSAGE = 'Le stock disponible est insuffisant';
  END IF;

  v_products := ROUND(v_price * p_quantite);
  IF ROUND(v_products) < 1 THEN
    RAISE EXCEPTION USING MESSAGE = 'Le montant des produits est inférieur à un franc CFA';
  END IF;
  v_total := v_products + p_delivery_fee_xof;
  IF v_total > 99999999.99 THEN
    RAISE EXCEPTION USING MESSAGE = 'Le montant de la commande est trop élevé';
  END IF;

  INSERT INTO public.orders (
    product_id, acheteur_id, quantite, prix_total, montant_produits,
    frais_livraison_xof, distance_livraison_m, livraison_latitude,
    livraison_longitude, adresse_livraison, notes, paiement_statut
  )
  VALUES (
    p_product_id, p_buyer_id, p_quantite, v_total, v_products,
    p_delivery_fee_xof, p_distance_meters, p_delivery_latitude,
    p_delivery_longitude, BTRIM(p_adresse_livraison),
    NULLIF(BTRIM(p_notes), ''), 'non_paye'
  )
  RETURNING id INTO v_order_id;

  RETURN jsonb_build_object(
    'id', v_order_id,
    'montant_produits', v_products,
    'frais_livraison_xof', p_delivery_fee_xof,
    'prix_total', v_total,
    'distance_livraison_m', p_distance_meters,
    'paiement_statut', 'non_paye'
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.simulate_order_payment(
  p_buyer_id UUID,
  p_order_id UUID
)
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_status TEXT;
BEGIN
  SELECT o.paiement_statut INTO v_status
  FROM public.orders o
  WHERE o.id = p_order_id AND o.acheteur_id = p_buyer_id
    AND o.statut = 'en_attente'
  FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION USING MESSAGE = 'Commande introuvable ou non payable';
  END IF;
  IF v_status <> 'non_paye' THEN
    RAISE EXCEPTION USING MESSAGE = 'Cette commande a déjà été payée ou ne peut pas l’être';
  END IF;
  UPDATE public.orders SET paiement_statut = 'escrowe_demo' WHERE id = p_order_id;
  RETURN 'escrowe_demo';
END;
$$;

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
  IF v_payment_status NOT IN ('escrowe_demo', 'legacy') THEN
    RAISE EXCEPTION USING MESSAGE = 'Le paiement doit être placé en séquestre avant confirmation';
  END IF;
  IF v_stock < v_quantity THEN
    RAISE EXCEPTION USING MESSAGE = 'Stock insuffisant pour confirmer cette commande';
  END IF;
  UPDATE public.orders SET statut = 'confirmee' WHERE id = p_order_id;
END;
$$;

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
  IF v_payment_status <> 'escrowe_demo' OR v_driver_id IS NULL THEN
    RAISE EXCEPTION USING MESSAGE = 'Le séquestre ne peut pas être libéré';
  END IF;

  v_products_xof := ROUND(v_products)::BIGINT;
  v_commission_xof := ROUND(v_products_xof * 0.05)::BIGINT;
  INSERT INTO public.wallet_ledger (order_id, owner_id, entry_type, amount_xof)
  VALUES
    (p_order_id, v_farmer_id, 'farmer_credit', v_products_xof - v_commission_xof),
    (p_order_id, v_driver_id, 'driver_credit', v_delivery_fee);
  IF v_commission_xof > 0 THEN
    INSERT INTO public.wallet_ledger (order_id, owner_id, entry_type, amount_xof)
    VALUES (p_order_id, NULL, 'platform_commission', v_commission_xof);
  END IF;
  UPDATE public.orders SET paiement_statut = 'libere_demo' WHERE id = p_order_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.advance_delivery(
  p_delivery_id UUID,
  p_next_status public.delivery_status,
  p_code TEXT DEFAULT NULL
)
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_role public.user_role;
  v_status public.delivery_status;
  v_driver_id UUID;
  v_order_id UUID;
  v_code CHAR(4);
  v_attempts SMALLINT;
  v_blocked_until TIMESTAMPTZ;
BEGIN
  SELECT u.role INTO v_role FROM public.users u WHERE u.id = auth.uid();
  IF v_role IS DISTINCT FROM 'livreur'::public.user_role THEN
    RAISE EXCEPTION USING MESSAGE = 'Seul un livreur peut mettre à jour une mission';
  END IF;
  SELECT d.statut, d.livreur_id, d.order_id
  INTO v_status, v_driver_id, v_order_id
  FROM public.deliveries d WHERE d.id = p_delivery_id FOR UPDATE;
  IF NOT FOUND OR v_driver_id IS DISTINCT FROM auth.uid() THEN
    RAISE EXCEPTION USING MESSAGE = 'Mission introuvable ou non attribuée à ce livreur';
  END IF;
  IF v_status = 'acceptee'::public.delivery_status
    AND p_next_status = 'en_cours'::public.delivery_status THEN
    UPDATE public.deliveries SET statut = p_next_status WHERE id = p_delivery_id;
    RETURN 'started';
  END IF;

  IF v_status IS DISTINCT FROM 'en_cours'::public.delivery_status
    OR p_next_status IS DISTINCT FROM 'terminee'::public.delivery_status THEN
    RAISE EXCEPTION USING MESSAGE = 'Transition de livraison non autorisée';
  END IF;

  SELECT c.code, c.failed_attempts, c.blocked_until
  INTO v_code, v_attempts, v_blocked_until
  FROM public.delivery_codes c
  WHERE c.order_id = v_order_id
  FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION USING MESSAGE = 'Code de livraison introuvable';
  END IF;
  IF v_blocked_until > NOW() THEN
    RETURN 'blocked';
  END IF;
  IF v_blocked_until IS NOT NULL THEN
    v_attempts := 0;
    UPDATE public.delivery_codes
    SET failed_attempts = 0, blocked_until = NULL
    WHERE order_id = v_order_id;
  END IF;
  IF p_code IS NULL OR p_code !~ '^[0-9]{4}$' OR p_code <> RTRIM(v_code) THEN
    v_attempts := v_attempts + 1;
    UPDATE public.delivery_codes
    SET failed_attempts = v_attempts,
        blocked_until = CASE
          WHEN v_attempts >= 5 THEN NOW() + INTERVAL '15 minutes'
          ELSE NULL
        END
    WHERE order_id = v_order_id;
    RETURN CASE WHEN v_attempts >= 5 THEN 'blocked' ELSE 'invalid_code' END;
  END IF;

  UPDATE public.delivery_codes
  SET failed_attempts = 0, blocked_until = NULL
  WHERE order_id = v_order_id;
  PERFORM public.release_demo_escrow(v_order_id);
  UPDATE public.deliveries SET statut = p_next_status WHERE id = p_delivery_id;
  RETURN 'completed';
END;
$$;

REVOKE ALL ON FUNCTION public.place_order(UUID, NUMERIC, TEXT, TEXT)
  FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.place_order_with_delivery_quote(
  UUID, UUID, NUMERIC, TEXT, TEXT, DOUBLE PRECISION, DOUBLE PRECISION, INTEGER, BIGINT
) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.place_order_with_delivery_quote(
  UUID, UUID, NUMERIC, TEXT, TEXT, DOUBLE PRECISION, DOUBLE PRECISION, INTEGER, BIGINT
) TO service_role;
REVOKE ALL ON FUNCTION public.simulate_order_payment(UUID, UUID)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.simulate_order_payment(UUID, UUID) TO service_role;
REVOKE ALL ON FUNCTION public.release_demo_escrow(UUID)
  FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.confirm_order(UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.confirm_order(UUID) TO authenticated;
REVOKE ALL ON FUNCTION public.advance_delivery(UUID, public.delivery_status, TEXT)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.advance_delivery(UUID, public.delivery_status, TEXT)
  TO authenticated;

COMMIT;
