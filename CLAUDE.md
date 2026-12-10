# Bana-Bana

Marketplace agricole B2B et B2C pour le Sénégal. L'application fait le travail des « bana-bana » (intermédiaires qui vont chez les producteurs, souvent en agriculture traditionnelle, et écoulent leurs récoltes) : elle met en relation directe agriculteurs, acheteurs (particuliers, restaurants, commerçants) et livreurs.

## Trois interfaces

| Rôle | Dossiers | Public | Langue |
|---|---|---|---|
| Agriculteur | `frontend/src/app/agriculteur`, `components/farmer` | Souvent non lettré, wolof, Android d'entrée de gamme, 3G | Wolof d'abord, français |
| Acheteur | `frontend/src/app/acheteur`, `components/buyer` | Particuliers et professionnels (B2C et B2B) | Français |
| Livreur | `frontend/src/app/livreur`, `components/delivery` | Voiture, camion ou tiak-tiak (moto) | Français et wolof ; reprend les composants simplifiés de l'agriculteur |

## Stack

- Frontend : Next.js 14 (App Router), Tailwind, PWA. Textes dans `frontend/src/lib/i18n.ts` (fr + wo), langue dans `contexts/LocaleContext.tsx`.
- Backend : FastAPI dans `backend/app` ; routes IA `routers/vision.py` (photo → produit), `routers/speech.py` (audio → texte), `routers/product_voice.py` (phrase → produit structuré), commandes dans `routers/orders.py`.
- Base : Supabase (Postgres + RLS + Storage + Realtime). Schéma de référence `supabase/schema.sql`, puis migrations datées dans `supabase/migrations/`.
- Déploiement : frontend sur Vercel, backend sur Render (offre gratuite, 512 Mo de RAM : pas de gros modèle local).

## Commandes

```bash
# Backend
cd backend
.venv/Scripts/python -m uvicorn app.main:app --reload --port 8000
.venv/Scripts/python -m unittest discover -s tests -v

# Frontend
cd frontend
npm run dev
npm run lint
npm run build
npm test            # node --test (src/**/*.test.mts, Node ≥ 22.18)
npm run audio:manifest  # après ajout de clips wolof
```

## Règles du projet

1. **L'agriculteur ne doit jamais être bloqué par la lecture ou l'écriture.** Chaque action essentielle a un pictogramme ou une photo, un retour vocal, et une alternative à la saisie clavier (photo, voix, choix par image). Gros boutons (≥ 48 px), un écran = une tâche.
2. **Wolof partout côté agriculteur et livreur.** Aucun texte en dur dans les composants : tout passe par `i18n.ts`. Les traductions wolof doivent être relues par un locuteur natif.
3. **Réseau faible.** Compresser images et audios côté client, messages d'erreur simples, prévoir le hors-ligne (PWA).
4. **Sécurité en base, pas dans l'interface.** Commandes, stock, livraisons, OTP et portefeuille passent par des fonctions SQL transactionnelles ou par l'API. `RequireAuth` et `middleware.ts` ne sont qu'un confort d'interface.
5. **IA honnête.** Une route IA ne renvoie jamais une fausse réussite : sans clé, c'est un mode démo explicite (`demo: true`) ; en cas de panne, une erreur 502/503 claire. Le modèle utilisé se configure par variable d'environnement. Valider la sortie du modèle avec Pydantic.
6. **Secrets** uniquement dans `backend/.env` (non suivi). Jamais de clé serveur dans `NEXT_PUBLIC_*`.
7. **Tests** : toute nouvelle route ou règle métier a un test dans `backend/tests/` avec fournisseurs simulés.

## Points connus

- `docs/AUDIT.md` : audit de sécurité de novembre 2026 et état des correctifs.
- `docs/PLAN_IA_AGRICULTEUR.md` : plan de l'assistant IA (image + voix wolof).
- `docs/TEST_TERRAIN.md` : protocole du test terrain. Mesures dans `field_test_events`, seulement si `NEXT_PUBLIC_FIELD_TEST=1` et pour les comptes inscrits dans `field_test_participants` (`lib/fieldTest.ts`). Un livreur garde au plus 3 missions en cours ; `mission_contacts()` ne donne les numéros qu'au livreur de la mission.
- Whisper (OpenAI) ne prend pas en charge le wolof. La transcription passe par `backend/app/ai/asr.py` (un fournisseur par langue : `ASR_PROVIDER_FR`, `ASR_PROVIDER_WO`). Le wolof reste désactivé (`none`, réponse 503 explicite) tant que `backend/scripts/benchmark_asr.py` n'a pas départagé les fournisseurs sur de vrais enregistrements.
- Gemini passe par `backend/app/ai/gemini.py` (SDK `google-genai`, modèle `GEMINI_MODEL`).
- Les routes IA exigent un jeton Supabase d'agriculteur ou de livreur (`backend/app/auth.py`, limite `AI_RATE_LIMIT_PER_HOUR`).
- Composants vocaux partagés (agriculteur, livreur) : `frontend/src/components/voice/`. Assistant : `backend/app/routers/assistant.py` + `components/farmer/FarmerAssistant.tsx` ; le serveur renvoie des intentions, l'interface compose les phrases depuis `i18n.ts`.
- Voix de sortie wolof : clips préenregistrés dans `frontend/public/audio/wo/` (outil `/voix-wolof`, liste `manifest.json`) ; `say()` ne joue une phrase que si tous ses clips existent. Modifier un texte wolof de `i18n.ts` impose de réenregistrer ses clips.
- Prix indicatif : `backend/app/routers/market.py` calcule médiane et fourchette sur les annonces de la plateforme (au moins 3) ; jamais un prix donné par l'IA.
- Prix en wolof : on compte souvent en **dërëm** (1 dërëm = 5 francs CFA). Toute extraction ou relecture de prix doit en tenir compte.
- Véhicule du livreur : table `driver_vehicles` (type `tiak_tiak` / `voiture` / `camion`, charge en kg) ; `accept_delivery` refuse une mission plus lourde que la charge. `deliveries.vehicule_requis` est déduit du poids (≤ 50 kg tiak-tiak, ≤ 500 kg voiture, au-delà camion). Les missions libres se lisent par la fonction `available_missions()` (sans GPS ni acheteur) ; un livreur ne lit la commande que de ses propres missions. Assistant livreur : `routers/driver_assistant.py` + `components/delivery/DriverAssistant.tsx`.

## Outils Claude du projet

Dans `.claude/` (adaptés d'everything-claude-code, licence MIT, sans ses hooks) :
- agents `planner`, `code-reviewer`, `security-reviewer`, `tdd-guide`, `farmer-ux-reviewer` ;
- agent `qa-tester` : lance tests et builds et contrôle la cohérence entre couches (API ↔ frontend, base ↔ code, fr ↔ wo, configuration). À passer après chaque étape de développement ;
- skill `verifier` (tests, build, secrets, diff avant commit).
