Bana-Bana — Déploiement rapide

Frontend (Vercel):
- Connecter le dépôt, racine: `frontend/`.
- Définir les variables d'environnement: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `NEXT_PUBLIC_API_URL`.

Backend (Render):
- Déployer le dossier `backend/` via `render.yaml`.
- Variables: `GOOGLE_GEMINI_API_KEY` (optionnel), `SUPABASE_SERVICE_KEY`, `SUPABASE_URL`.

Supabase:
- Importer les fichiers SQL depuis le dossier `supabase/` (exécuter `bana_bana_schema.sql` en premier).
- Configurer Storage pour les images.

IA et reconnaissance vocale:
- Gemini Vision: configurez `GOOGLE_GEMINI_API_KEY` ou utilisez un mode démo sur le backend.
- Whisper (reconnaissance vocale Wolof): exécuter localement un service Python (FastAPI) qui appelle Whisper (open-source) pour traiter les enregistrements audio compressés.

Contraintes mobiles / PWA:
- Activer PWA dans Next.js (manifest, service worker).
- Compresser images côté client avant upload (qualité réduite) pour 3G.

Notes:
- Tous les composants visuels pour l'agriculteur doivent être en Wolof; les autres en Français.
- Le fichier `supabase/bana_bana_schema.sql` contient le schéma initial des tables.
