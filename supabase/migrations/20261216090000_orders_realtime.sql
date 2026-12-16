-- Alertes dans l'application : les commandes sont diffusées par Realtime.
--
-- Realtime applique la RLS de orders à chaque abonné : l'acheteur ne reçoit que ses commandes,
-- l'agriculteur celles de ses annonces, le livreur celles de ses propres missions (politique
-- 20261210150000). Rien de plus que ce qu'ils lisent déjà ; le message ne sert qu'à déclencher
-- un rechargement (son, vibration, voix côté interface). Les anonymes n'ont pas de lecture sur orders.
BEGIN;

REVOKE SELECT ON TABLE public.orders FROM anon;

DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.orders;
EXCEPTION
  WHEN duplicate_object THEN NULL;
  WHEN undefined_object THEN NULL;
END;
$$;

COMMIT;
