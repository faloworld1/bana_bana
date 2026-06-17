-- Activer Realtime pour la messagerie
-- Exécuter dans l'éditeur SQL Supabase

ALTER PUBLICATION supabase_realtime ADD TABLE public.messages;
