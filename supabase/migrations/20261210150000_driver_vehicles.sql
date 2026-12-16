-- Phase 5 : véhicule du livreur (tiak-tiak, voiture, camion) et véhicule requis par livraison.
-- Le livreur déclare son véhicule et sa charge maximale ; il ne peut accepter qu'une mission
-- dont le poids tient dans son véhicule (contrôle dans accept_delivery, pas seulement dans l'interface).
-- Seuils par défaut (à valider avec l'équipe) : tiak-tiak ≤ 50 kg, voiture ≤ 500 kg, camion au-delà.
BEGIN;

DO $$
BEGIN
  CREATE TYPE public.vehicle_type AS ENUM ('tiak_tiak', 'voiture', 'camion');
EXCEPTION
  WHEN duplicate_object THEN NULL;
END;
$$;

CREATE TABLE IF NOT EXISTS public.driver_vehicles (
  user_id UUID PRIMARY KEY REFERENCES public.users(id) ON DELETE CASCADE,
  type public.vehicle_type NOT NULL,
  capacite_kg INTEGER NOT NULL CHECK (capacite_kg BETWEEN 1 AND 40000),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE public.driver_vehicles ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.driver_vehicles FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON TABLE public.driver_vehicles TO authenticated;
GRANT ALL ON TABLE public.driver_vehicles TO service_role;
DROP POLICY IF EXISTS "Drivers manage their own vehicle" ON public.driver_vehicles;
CREATE POLICY "Drivers manage their own vehicle"
  ON public.driver_vehicles FOR ALL
  USING (
    auth.uid() = user_id
    AND EXISTS (SELECT 1 FROM public.users u WHERE u.id = auth.uid() AND u.role = 'livreur')
  )
  WITH CHECK (
    auth.uid() = user_id
    AND EXISTS (SELECT 1 FROM public.users u WHERE u.id = auth.uid() AND u.role = 'livreur')
  );

-- Véhicule le plus petit qui convient au poids, pour l'affichage et le tri des missions.
CREATE OR REPLACE FUNCTION public.required_vehicle(p_weight_kg NUMERIC)
RETURNS public.vehicle_type
LANGUAGE sql
IMMUTABLE
SET search_path = ''
AS $$
  SELECT CASE
    WHEN p_weight_kg IS NULL OR p_weight_kg <= 50 THEN 'tiak_tiak'::public.vehicle_type
    WHEN p_weight_kg <= 500 THEN 'voiture'::public.vehicle_type
    ELSE 'camion'::public.vehicle_type
  END;
$$;

ALTER TABLE public.deliveries ADD COLUMN IF NOT EXISTS vehicule_requis public.vehicle_type;

CREATE OR REPLACE FUNCTION public.set_delivery_vehicle()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  SELECT public.required_vehicle(o.quantite) INTO NEW.vehicule_requis
  FROM public.orders o WHERE o.id = NEW.order_id;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_delivery_set_vehicle ON public.deliveries;
CREATE TRIGGER on_delivery_set_vehicle
  BEFORE INSERT ON public.deliveries
  FOR EACH ROW EXECUTE FUNCTION public.set_delivery_vehicle();

UPDATE public.deliveries d
SET vehicule_requis = public.required_vehicle(o.quantite)
FROM public.orders o
WHERE o.id = d.order_id AND d.vehicule_requis IS NULL;

-- Accepter une mission : même règle qu'avant, plus la charge du véhicule.
-- Les positions GPS (exploitation et acheteur) ne sont copiées dans la mission qu'à l'acceptation :
-- seul le livreur qui l'a acceptée les voit (voir aussi la politique sur orders plus bas).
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

-- Missions déjà acceptées avant cette migration : mêmes positions que l'acceptation aurait copiées.
UPDATE public.deliveries d
SET latitude_depart = COALESCE(d.latitude_depart, fl.latitude),
    longitude_depart = COALESCE(d.longitude_depart, fl.longitude),
    latitude_arrivee = COALESCE(d.latitude_arrivee, o.livraison_latitude),
    longitude_arrivee = COALESCE(d.longitude_arrivee, o.livraison_longitude)
FROM public.orders o
JOIN public.products p ON p.id = o.product_id
LEFT JOIN public.farmer_locations fl ON fl.user_id = p.user_id
WHERE o.id = d.order_id AND d.statut IN ('acceptee', 'en_cours');

-- Un livreur ne lit plus la commande (GPS, notes, acheteur) d'une mission qu'il n'a pas acceptée.
DROP POLICY IF EXISTS "Livreurs can view delivery orders" ON public.orders;
CREATE POLICY "Livreurs can view delivery orders"
  ON public.orders FOR SELECT
  USING (
    EXISTS (
      SELECT 1
      FROM public.deliveries d
      JOIN public.users u ON u.id = auth.uid()
      WHERE d.order_id = orders.id
        AND u.role = 'livreur'
        AND d.livreur_id = auth.uid()
    )
  );

-- Missions libres : seulement ce qu'il faut pour choisir (produit, poids, frais, communes, adresses en texte).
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

REVOKE ALL ON FUNCTION public.available_missions() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.available_missions() TO authenticated;
REVOKE ALL ON FUNCTION public.required_vehicle(NUMERIC) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.required_vehicle(NUMERIC) TO authenticated, service_role;
REVOKE ALL ON FUNCTION public.set_delivery_vehicle() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.accept_delivery(UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.accept_delivery(UUID) TO authenticated;

COMMIT;
