-- Bana-Bana — Triggers et policies complémentaires
-- Exécuter après schema.sql

-- Livreurs peuvent voir les commandes liées aux livraisons
CREATE POLICY "Livreurs can view delivery orders"
  ON public.orders FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.deliveries d
      WHERE d.order_id = orders.id
        AND (d.statut = 'disponible' OR d.livreur_id = auth.uid())
    )
  );

-- Créer une livraison quand une commande est confirmée
CREATE OR REPLACE FUNCTION public.create_delivery_on_order_confirm()
RETURNS TRIGGER AS $$
DECLARE
  v_adresse_depart TEXT;
  v_adresse_arrivee TEXT;
BEGIN
  IF NEW.statut = 'confirmee' AND (OLD.statut IS NULL OR OLD.statut != 'confirmee') THEN
    SELECT p.localisation INTO v_adresse_depart
    FROM public.products p WHERE p.id = NEW.product_id;

    v_adresse_arrivee := COALESCE(NEW.adresse_livraison, 'À définir');

    INSERT INTO public.deliveries (order_id, statut, adresse_depart, adresse_arrivee)
    VALUES (NEW.id, 'disponible', v_adresse_depart, v_adresse_arrivee)
    ON CONFLICT DO NOTHING;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

CREATE TRIGGER on_order_confirmed
  AFTER INSERT OR UPDATE OF statut ON public.orders
  FOR EACH ROW EXECUTE FUNCTION public.create_delivery_on_order_confirm();

-- Mettre à jour la note moyenne du vendeur
CREATE OR REPLACE FUNCTION public.update_vendor_rating()
RETURNS TRIGGER AS $$
BEGIN
  UPDATE public.users
  SET
    note_moyenne = (
      SELECT ROUND(AVG(note)::numeric, 2)
      FROM public.ratings WHERE vendeur_id = NEW.vendeur_id
    ),
    nombre_notes = (
      SELECT COUNT(*) FROM public.ratings WHERE vendeur_id = NEW.vendeur_id
    )
  WHERE id = NEW.vendeur_id;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

CREATE TRIGGER on_rating_insert
  AFTER INSERT ON public.ratings
  FOR EACH ROW EXECUTE FUNCTION public.update_vendor_rating();

-- Réduire le stock produit après commande confirmée
CREATE OR REPLACE FUNCTION public.update_product_stock()
RETURNS TRIGGER AS $$
BEGIN
  IF NEW.statut = 'confirmee' AND (OLD.statut IS NULL OR OLD.statut = 'en_attente') THEN
    UPDATE public.products
    SET quantite = GREATEST(0, quantite - NEW.quantite),
        statut = CASE
          WHEN quantite - NEW.quantite <= 0 THEN 'epuise'::product_status
          ELSE statut
        END
    WHERE id = NEW.product_id;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

CREATE TRIGGER on_order_stock_update
  AFTER UPDATE OF statut ON public.orders
  FOR EACH ROW EXECUTE FUNCTION public.update_product_stock();

-- Synchroniser statut commande quand livraison terminée
CREATE OR REPLACE FUNCTION public.sync_order_on_delivery_complete()
RETURNS TRIGGER AS $$
BEGIN
  IF NEW.statut = 'terminee' AND OLD.statut != 'terminee' THEN
    UPDATE public.orders SET statut = 'livree' WHERE id = NEW.order_id;
    NEW.date_livraison := NOW();
  END IF;
  IF NEW.statut = 'en_cours' AND OLD.statut = 'acceptee' THEN
    UPDATE public.orders SET statut = 'en_livraison' WHERE id = NEW.order_id;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

CREATE TRIGGER on_delivery_status_change
  BEFORE UPDATE OF statut ON public.deliveries
  FOR EACH ROW EXECUTE FUNCTION public.sync_order_on_delivery_complete();
