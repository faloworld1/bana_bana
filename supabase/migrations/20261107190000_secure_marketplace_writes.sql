BEGIN;

CREATE TABLE IF NOT EXISTS public.delivery_codes (
  order_id UUID PRIMARY KEY REFERENCES public.orders(id) ON DELETE CASCADE,
  acheteur_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  code CHAR(4) NOT NULL CHECK (code ~ '^[0-9]{4}$'),
  failed_attempts SMALLINT NOT NULL DEFAULT 0 CHECK (failed_attempts BETWEEN 0 AND 5),
  blocked_until TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW()
);
INSERT INTO public.delivery_codes (order_id, acheteur_id, code)
SELECT d.order_id,
       o.acheteur_id,
       LPAD(
         SUBSTRING(
           REGEXP_REPLACE(
             pg_catalog.gen_random_uuid()::TEXT || pg_catalog.gen_random_uuid()::TEXT,
             '[^0-9]',
             '',
             'g'
           ),
           1,
           4
         ),
         4,
         '0'
       )
FROM public.deliveries d
JOIN public.orders o ON o.id = d.order_id
WHERE d.statut NOT IN ('terminee', 'annulee')
ON CONFLICT (order_id) DO NOTHING;
ALTER TABLE public.delivery_codes ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.delivery_codes FROM PUBLIC, anon, authenticated;
GRANT SELECT (order_id, code, created_at)
  ON TABLE public.delivery_codes TO authenticated;
DROP POLICY IF EXISTS "Buyers can view their delivery codes" ON public.delivery_codes;
CREATE POLICY "Buyers can view their delivery codes"
  ON public.delivery_codes FOR SELECT
  USING (auth.uid() = acheteur_id);

REVOKE ALL ON TABLE public.users FROM PUBLIC, anon, authenticated;
GRANT SELECT (id, role, nom, commune, avatar_url, note_moyenne, nombre_notes, created_at, updated_at)
  ON TABLE public.users TO anon, authenticated;
GRANT UPDATE (nom, telephone, commune, avatar_url)
  ON TABLE public.users TO authenticated;

DROP POLICY IF EXISTS "Users can view all profiles" ON public.users;
DROP POLICY IF EXISTS "Users can view public profile fields" ON public.users;
CREATE POLICY "Users can view public profile fields"
  ON public.users FOR SELECT USING (true);

DROP POLICY IF EXISTS "Anyone can view available products" ON public.products;
DROP POLICY IF EXISTS "Anyone can view products" ON public.products;
DROP POLICY IF EXISTS "Agriculteurs can insert own products" ON public.products;
DROP POLICY IF EXISTS "Agriculteurs can update own products" ON public.products;
DROP POLICY IF EXISTS "Agriculteurs can delete own products" ON public.products;
CREATE POLICY "Anyone can view products"
  ON public.products FOR SELECT USING (true);
CREATE POLICY "Agriculteurs can insert own products"
  ON public.products FOR INSERT
  WITH CHECK (
    auth.uid() = user_id
    AND EXISTS (
      SELECT 1 FROM public.users u
      WHERE u.id = auth.uid() AND u.role = 'agriculteur'
    )
  );
CREATE POLICY "Agriculteurs can update own products"
  ON public.products FOR UPDATE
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
CREATE POLICY "Agriculteurs can delete own products"
  ON public.products FOR DELETE
  USING (
    auth.uid() = user_id
    AND EXISTS (
      SELECT 1 FROM public.users u
      WHERE u.id = auth.uid() AND u.role = 'agriculteur'
    )
  );

DROP POLICY IF EXISTS "Acheteurs can create orders" ON public.orders;
DROP POLICY IF EXISTS "Order parties can update orders" ON public.orders;
DROP POLICY IF EXISTS "Livreurs can view delivery orders" ON public.orders;
REVOKE INSERT, UPDATE, DELETE ON TABLE public.orders FROM PUBLIC, anon, authenticated;
REVOKE INSERT, UPDATE, DELETE ON TABLE public.deliveries FROM PUBLIC, anon, authenticated;
CREATE POLICY "Livreurs can view delivery orders"
  ON public.orders FOR SELECT
  USING (
    EXISTS (
      SELECT 1
      FROM public.deliveries d
      JOIN public.users u ON u.id = auth.uid()
      WHERE d.order_id = orders.id
        AND u.role = 'livreur'
        AND (d.statut = 'disponible' OR d.livreur_id = auth.uid())
    )
  );

DROP POLICY IF EXISTS "Livreurs can view available deliveries" ON public.deliveries;
DROP POLICY IF EXISTS "Livreurs can accept deliveries" ON public.deliveries;
CREATE POLICY "Livreurs can view available deliveries"
  ON public.deliveries FOR SELECT
  USING (
    livreur_id = auth.uid()
    OR (
      statut = 'disponible'
      AND EXISTS (
        SELECT 1 FROM public.users u
        WHERE u.id = auth.uid() AND u.role = 'livreur'
      )
    )
  );

DROP POLICY IF EXISTS "Acheteurs can rate after order" ON public.ratings;
DROP POLICY IF EXISTS "Acheteurs can rate delivered orders" ON public.ratings;
CREATE POLICY "Acheteurs can rate delivered orders"
  ON public.ratings FOR INSERT
  WITH CHECK (
    auth.uid() = acheteur_id
    AND EXISTS (
      SELECT 1 FROM public.users u
      WHERE u.id = auth.uid() AND u.role = 'acheteur'
    )
    AND EXISTS (
      SELECT 1
      FROM public.orders o
      JOIN public.products p ON p.id = o.product_id
      WHERE o.id = order_id
        AND o.acheteur_id = auth.uid()
        AND o.statut = 'livree'
        AND p.user_id = vendeur_id
    )
  );

DROP POLICY IF EXISTS "Agriculteurs peuvent uploader photos" ON storage.objects;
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

DROP POLICY IF EXISTS "Propriétaire peut modifier ses photos" ON storage.objects;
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

DROP POLICY IF EXISTS "Propriétaire peut supprimer ses photos" ON storage.objects;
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

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  INSERT INTO public.users (id, role, nom, telephone, commune)
  VALUES (
    NEW.id,
    COALESCE((NEW.raw_user_meta_data->>'role')::public.user_role, 'acheteur'),
    COALESCE(NEW.raw_user_meta_data->>'nom', NEW.email),
    NEW.raw_user_meta_data->>'telephone',
    NEW.raw_user_meta_data->>'commune'
  );
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.create_delivery_on_order_confirm()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_adresse_depart TEXT;
  v_adresse_arrivee TEXT;
  v_code CHAR(4);
BEGIN
  IF NEW.statut = 'confirmee' AND OLD.statut IS DISTINCT FROM 'confirmee' THEN
    SELECT p.localisation INTO v_adresse_depart
    FROM public.products p WHERE p.id = NEW.product_id;
    v_adresse_arrivee := COALESCE(NEW.adresse_livraison, 'À définir');
    v_code := LPAD(
      SUBSTRING(
        REGEXP_REPLACE(
          pg_catalog.gen_random_uuid()::TEXT || pg_catalog.gen_random_uuid()::TEXT,
          '[^0-9]',
          '',
          'g'
        ),
        1,
        4
      ),
      4,
      '0'
    );
    INSERT INTO public.deliveries (order_id, statut, adresse_depart, adresse_arrivee)
    VALUES (NEW.id, 'disponible', v_adresse_depart, v_adresse_arrivee);
    INSERT INTO public.delivery_codes (order_id, acheteur_id, code)
    VALUES (NEW.id, NEW.acheteur_id, v_code);
  END IF;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.update_vendor_rating()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  UPDATE public.users
  SET
    note_moyenne = (
      SELECT ROUND(AVG(r.note)::numeric, 2)
      FROM public.ratings r WHERE r.vendeur_id = NEW.vendeur_id
    ),
    nombre_notes = (
      SELECT COUNT(*) FROM public.ratings r WHERE r.vendeur_id = NEW.vendeur_id
    )
  WHERE id = NEW.vendeur_id;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.update_product_stock()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF NEW.statut = 'confirmee' AND OLD.statut IS DISTINCT FROM 'confirmee' THEN
    UPDATE public.products
    SET quantite = quantite - NEW.quantite,
        statut = CASE
          WHEN quantite - NEW.quantite = 0 THEN 'epuise'::public.product_status
          ELSE statut
        END
    WHERE id = NEW.product_id
      AND quantite >= NEW.quantite;

    IF NOT FOUND THEN
      RAISE EXCEPTION USING MESSAGE = 'Stock insuffisant pour confirmer cette commande';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.sync_order_on_delivery_complete()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF NEW.statut = 'terminee' AND OLD.statut IS DISTINCT FROM 'terminee' THEN
    UPDATE public.orders SET statut = 'livree' WHERE id = NEW.order_id;
    NEW.date_livraison := NOW();
  ELSIF NEW.statut = 'en_cours' AND OLD.statut = 'acceptee' THEN
    UPDATE public.orders SET statut = 'en_livraison' WHERE id = NEW.order_id;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_order_confirmed ON public.orders;
CREATE TRIGGER on_order_confirmed
  AFTER UPDATE OF statut ON public.orders
  FOR EACH ROW EXECUTE FUNCTION public.create_delivery_on_order_confirm();
DROP TRIGGER IF EXISTS on_rating_insert ON public.ratings;
CREATE TRIGGER on_rating_insert
  AFTER INSERT ON public.ratings
  FOR EACH ROW EXECUTE FUNCTION public.update_vendor_rating();
DROP TRIGGER IF EXISTS on_order_stock_update ON public.orders;
CREATE TRIGGER on_order_stock_update
  AFTER UPDATE OF statut ON public.orders
  FOR EACH ROW EXECUTE FUNCTION public.update_product_stock();
DROP TRIGGER IF EXISTS on_delivery_status_change ON public.deliveries;
CREATE TRIGGER on_delivery_status_change
  BEFORE UPDATE OF statut ON public.deliveries
  FOR EACH ROW EXECUTE FUNCTION public.sync_order_on_delivery_complete();

CREATE OR REPLACE FUNCTION public.place_order(
  p_product_id UUID,
  p_quantite NUMERIC,
  p_adresse_livraison TEXT,
  p_notes TEXT DEFAULT NULL
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_buyer_role public.user_role;
  v_price NUMERIC(10, 2);
  v_stock NUMERIC(10, 2);
  v_order_id UUID;
BEGIN
  SELECT u.role INTO v_buyer_role
  FROM public.users u WHERE u.id = auth.uid();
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
  IF v_price * p_quantite > 99999999.99 THEN
    RAISE EXCEPTION USING MESSAGE = 'Le montant de la commande est trop élevé';
  END IF;

  INSERT INTO public.orders (
    product_id, acheteur_id, quantite, prix_total, adresse_livraison, notes
  )
  VALUES (
    p_product_id, auth.uid(), p_quantite, ROUND(v_price * p_quantite, 2),
    BTRIM(p_adresse_livraison), NULLIF(BTRIM(p_notes), '')
  )
  RETURNING id INTO v_order_id;
  RETURN v_order_id;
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
BEGIN
  SELECT u.role INTO v_role FROM public.users u WHERE u.id = auth.uid();
  IF v_role IS DISTINCT FROM 'agriculteur'::public.user_role THEN
    RAISE EXCEPTION USING MESSAGE = 'Seul un agriculteur peut confirmer une commande';
  END IF;
  SELECT p.quantite, o.quantite INTO v_stock, v_quantity
  FROM public.orders o
  JOIN public.products p ON p.id = o.product_id
  WHERE o.id = p_order_id
    AND o.statut = 'en_attente'
    AND p.user_id = auth.uid()
  FOR UPDATE OF o, p;
  IF NOT FOUND THEN
    RAISE EXCEPTION USING MESSAGE = 'Commande introuvable ou déjà traitée';
  END IF;
  IF v_stock < v_quantity THEN
    RAISE EXCEPTION USING MESSAGE = 'Stock insuffisant pour confirmer cette commande';
  END IF;
  UPDATE public.orders SET statut = 'confirmee' WHERE id = p_order_id;
END;
$$;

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
BEGIN
  SELECT u.role INTO v_role FROM public.users u WHERE u.id = auth.uid();
  IF v_role IS DISTINCT FROM 'livreur'::public.user_role THEN
    RAISE EXCEPTION USING MESSAGE = 'Seul un livreur peut accepter une mission';
  END IF;
  SELECT d.statut, d.livreur_id INTO v_status, v_driver_id
  FROM public.deliveries d WHERE d.id = p_delivery_id FOR UPDATE;
  IF NOT FOUND
    OR v_status IS DISTINCT FROM 'disponible'::public.delivery_status
    OR v_driver_id IS NOT NULL THEN
    RAISE EXCEPTION USING MESSAGE = 'Cette mission n’est plus disponible';
  END IF;
  UPDATE public.deliveries
  SET livreur_id = auth.uid(), statut = 'acceptee', date_acceptation = NOW()
  WHERE id = p_delivery_id;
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
  UPDATE public.deliveries SET statut = p_next_status WHERE id = p_delivery_id;
  RETURN 'completed';
END;
$$;

REVOKE ALL ON FUNCTION public.place_order(UUID, NUMERIC, TEXT, TEXT) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.confirm_order(UUID) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.accept_delivery(UUID) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.advance_delivery(UUID, public.delivery_status, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.place_order(UUID, NUMERIC, TEXT, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.confirm_order(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.accept_delivery(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.advance_delivery(UUID, public.delivery_status, TEXT) TO authenticated;

REVOKE ALL ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.create_delivery_on_order_confirm() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.update_vendor_rating() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.update_product_stock() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.sync_order_on_delivery_complete() FROM PUBLIC, anon, authenticated;

COMMIT;
