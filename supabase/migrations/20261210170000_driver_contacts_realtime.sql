-- Préparation du test terrain (phase 6), côté livreur :
-- 1. au plus 3 missions actives par livreur (accept_delivery) ;
-- 2. numéros de l'agriculteur et du client, pour le seul livreur d'une mission en cours ;
-- 3. Realtime sur les livraisons, pour voir arriver les missions sans recharger.
BEGIN;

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

  SELECT v.capacite_kg INTO v_capacity FROM public.driver_vehicles v WHERE v.user_id = auth.uid();
  IF NOT FOUND THEN
    RAISE EXCEPTION USING MESSAGE = 'Indiquez d’abord votre véhicule', ERRCODE = 'P0001', HINT = 'vehicle_missing';
  END IF;

  -- Un livreur ne garde que quelques missions à la fois : sans plafond, un seul compte pourrait
  -- prendre toutes les missions (et obtenir tous les contacts par mission_contacts).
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

REVOKE ALL ON FUNCTION public.accept_delivery(UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.accept_delivery(UUID) TO authenticated;

CREATE OR REPLACE FUNCTION public.mission_contacts(p_delivery_id UUID)
RETURNS TABLE (agriculteur_telephone TEXT, acheteur_telephone TEXT)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  RETURN QUERY
  SELECT farmer.telephone::TEXT, buyer.telephone::TEXT
  FROM public.deliveries d
  JOIN public.orders o ON o.id = d.order_id
  JOIN public.products p ON p.id = o.product_id
  JOIN public.users farmer ON farmer.id = p.user_id
  JOIN public.users buyer ON buyer.id = o.acheteur_id
  WHERE d.id = p_delivery_id
    AND d.livreur_id = auth.uid()
    AND d.statut IN ('acceptee', 'en_cours');
  -- Aucune ligne si la mission n'est pas à moi ou n'est plus en cours : pas d'erreur qui renseignerait sur elle.
END;
$$;

REVOKE ALL ON FUNCTION public.mission_contacts(UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.mission_contacts(UUID) TO authenticated;

-- Les anonymes n'ont rien à lire dans deliveries (ni par REST, ni par Realtime).
REVOKE SELECT ON TABLE public.deliveries FROM anon;

-- Realtime respecte la RLS de deliveries : un livreur ne reçoit que les missions libres (sans GPS : ils ne
-- sont copiés qu'à l'acceptation) et les siennes. Une mission prise par un autre ne lui est plus visible,
-- donc il n'en reçoit pas le signal. Le message ne sert qu'à déclencher un rechargement.
DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.deliveries;
EXCEPTION
  WHEN duplicate_object THEN NULL;
  WHEN undefined_object THEN NULL;
END;
$$;

COMMIT;
