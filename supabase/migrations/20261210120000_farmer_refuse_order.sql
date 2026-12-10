-- Refus d'une commande par l'agriculteur.
-- Seule une commande « en_attente » sur un produit de l'agriculteur connecté peut être refusée.
-- Le stock n'est retiré qu'à la confirmation : rien à restituer.
-- Un paiement simulé placé en séquestre est marqué remboursé (aucun crédit de portefeuille).
BEGIN;

ALTER TABLE public.orders DROP CONSTRAINT IF EXISTS orders_paiement_statut_check;
ALTER TABLE public.orders
  ADD CONSTRAINT orders_paiement_statut_check
  CHECK (paiement_statut IN ('legacy', 'non_paye', 'escrowe_demo', 'libere_demo', 'rembourse_demo'));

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
        ELSE v_payment_status
      END
  WHERE id = p_order_id;
END;
$$;

REVOKE ALL ON FUNCTION public.refuse_order(UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.refuse_order(UUID) TO authenticated;

COMMIT;
