Bana-Bana — Déploiement rapide

Frontend (Vercel):
- Connecter le dépôt, racine: `frontend/`.
- Définir les variables d'environnement: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `NEXT_PUBLIC_API_URL`. `NEXT_PUBLIC_FIELD_TEST=1` uniquement sur le déploiement du test terrain (voir `docs/TEST_TERRAIN.md`), jamais en production.

Backend (Render):
- À la racine du dépôt, créer un Blueprint Render avec `render.yaml`. Le service utilise `backend/` comme racine, installe `backend/requirements.txt` et démarre Uvicorn sur le port fourni par Render.
- Renseigner `FRONTEND_URL` avec l'origine de l'application Vercel pour CORS. `GOOGLE_GEMINI_API_KEY` est facultative; sans clé, l'identification reste en mode démo.
- Le contrôle de santé est disponible sur `/api/v1/health`; `/api/health` reste disponible pour compatibilité.
- L'extraction texte des annonces est disponible sur `POST /api/voice/parse-product`. Elle utilise Gemini quand `GOOGLE_GEMINI_API_KEY` est configurée et un parseur de démonstration limité sinon.
- Le calcul de livraison et la création de commande utilisent `POST /api/v1/orders`; ils requièrent un JWT Supabase et les clés serveur Supabase. La distance est estimée sur le serveur (vol d’oiseau × 1,35) ; avec `GOOGLE_MAPS_API_KEY` (facultative), elle est demandée à Google Routes, qui ne reçoit que les coordonnées GPS, jamais l’adresse texte.
- `PAYMENT_MODE=demo` active uniquement la simulation locale du séquestre et des crédits après OTP. Render force `PAYMENT_MODE=disabled`; les paiements et versements Wave/Orange Money réels ne sont pas encore intégrés.
- `SUPABASE_URL` et `SUPABASE_ANON_KEY` sont **obligatoires** : les routes IA (`/api/vision`, `/api/speech`, `/api/voice`) vérifient le jeton Supabase de l'utilisateur et répondent 503 si elles manquent. `SUPABASE_SERVICE_KEY` est requise par les commandes (`/api/v1/orders`) ; elle reste secrète, uniquement dans Render.
- Routes IA : réservées aux agriculteurs et livreurs connectés, limitées à `AI_RATE_LIMIT_PER_HOUR` appels par heure et par personne (30 par défaut). Le modèle Gemini se choisit avec `GEMINI_MODEL`.
- Voix : `ASR_PROVIDER_FR` (Render : `gemini`, utilisé seulement si la reconnaissance vocale du navigateur manque) et `ASR_PROVIDER_WO` choisissent le fournisseur de transcription par langue. Le wolof reste à `none` (réponse 503 explicite, l'interface propose la photo et les images) tant que le banc d'essai de `docs/PLAN_IA_AGRICULTEUR.md` (phase 1) n'a pas désigné un fournisseur.

Supabase:
- Pour un nouveau projet, exécuter dans l'ordre `schema.sql`, `storage.sql`, `triggers.sql` et `realtime.sql`, puis les migrations datées ci-dessous à partir de `20261107191000`.
- Pour une base existante, exécuter dans l'ordre les migrations de `supabase/migrations/` (`20261107190000_secure_marketplace_writes.sql`, `20261107191000_demo_escrow_and_delivery_quotes.sql`, `20261210120000_farmer_refuse_order.sql`, `20261210150000_driver_vehicles.sql`, `20261210170000_driver_contacts_realtime.sql`, `20261210180000_field_test_events.sql`, puis `20261215130000_staff_and_moderation.sql`, `20261215140000_order_lifecycle.sql` et `20261216090000_orders_realtime.sql`) sans relancer les scripts de création. Après `20261215130000`, chaque livreur doit être validé dans `/equipe` avant de voir des missions (voir README, « Espace équipe ») ; les livreurs qui avaient déjà pris une mission sont validés d'office par la migration. Pour l'annulation automatique des commandes en souffrance, planifier `expire_stale_orders()` avec pg_cron (README, « Espace équipe »). Sans `20261210150000`, le choix du véhicule et l'acceptation des missions échouent.
- Configurer Storage pour les images.

IA et reconnaissance vocale:
- Gemini Vision: configurez `GOOGLE_GEMINI_API_KEY` ou utilisez un mode démo sur le backend.
- Reconnaissance vocale : `backend/app/ai/asr.py`, un fournisseur par langue. Whisper (local, optionnel) ne gère que le français et ne tient pas dans l'offre gratuite de Render : en production, `ASR_PROVIDER_FR=gemini`. Le wolof attend le résultat du banc d'essai (`ASR_PROVIDER_WO=none`).

Contraintes mobiles / PWA:
- Activer PWA dans Next.js (manifest, service worker).
- Compresser images côté client avant upload (qualité réduite) pour 3G.

Notes:
- Tous les composants visuels pour l'agriculteur doivent être en Wolof; les autres en Français.
- `supabase/schema.sql` est le schéma canonique des tables et des politiques RLS.
