# Bana-Bana — Plateforme agricole SaaS Sénégal



Progressive Web App connectant **agriculteurs**, **acheteurs** (particuliers/restaurants) et **livreurs** au Sénégal.



## Stack technique



| Couche | Technologie | Hébergement |

|--------|-------------|-------------|

| Frontend | Next.js 14 (App Router), Tailwind CSS, PWA | Vercel |

| Backend | FastAPI (Python) — Gemini Vision + Whisper | Render (tier gratuit) |

| Base de données | Supabase (PostgreSQL + Auth + Storage + Realtime) | Supabase |



## Fonctionnalités



### Agriculteur (interface Wolof)

- Photo produit → identification automatique (Gemini Vision)

- Saisie vocale : français via le navigateur ou Gemini ; wolof via le fournisseur choisi au banc d'essai (Whisper ne gère pas le wolof)

- Tutoriel guidé en quatre étapes et choix de langue français/wolof

- Publication d'annonce (images compressées pour 3G)

- Gestion stock et confirmation de commandes

- Messagerie temps réel



### Acheteur / Restaurant (français)

- Catalogue avec filtres (catégorie, région, prix)

- Fiche produit, commande directe

- Suivi commandes et notation vendeur

- Messagerie



### Livreur (français)

- Missions de livraison disponibles

- Acceptation, démarrage, clôture de mission

- Historique des livraisons

- Messagerie



## Démarrage rapide

### Démonstration locale sans compte

La démo interactive fonctionne sans Supabase, clé API, compte utilisateur ou
transfert d'argent. Dans `frontend/`, lancez :

```bash
npm run demo
```

Ouvrez `http://localhost:3000/demo`. La page simule le parcours acheteur,
agriculteur et livreur dans le navigateur; utilisez le code affiché dans la vue
acheteur pour terminer la livraison dans la vue livreur. Cette simulation ne
crée aucune donnée réelle. Pour revenir au mode connecté normal, utilisez
`npm run dev` au lieu de `npm run demo`.

### 1. Supabase



1. Créez un projet sur [supabase.com](https://supabase.com)

2. Exécutez dans l'ordre dans **SQL Editor** :

   - `supabase/schema.sql`

   - `supabase/storage.sql`

   - `supabase/triggers.sql`

   - `supabase/realtime.sql`

   Pour une base déjà créée avec les anciens scripts, exécutez plutôt la migration
   `supabase/migrations/20261107190000_secure_marketplace_writes.sql`.

   Dans les deux cas, exécutez ensuite, dans l'ordre, les migrations suivantes de
   `supabase/migrations/` (`20261107191000`, `20261210120000`, `20261210150000`, `20261210170000`, `20261210180000`, `20261215130000`, `20261215140000`, `20261216090000`) :
   `20261210150000` crée le véhicule du livreur, sans lequel l'écran livreur ne fonctionne pas ;
   `20261215130000` crée l'espace équipe : sans validation par l'équipe, un livreur ne voit aucune mission
   (ceux qui avaient déjà pris une mission sont validés d'office par la migration) ;
   `20261215140000` ajoute l'annulation par l'acheteur, les délais, le format du téléphone et les litiges ;
   `20261216090000` diffuse les commandes par Realtime (alertes dans l'application).

   Le dossier `supabase/brouillons/` contient des scripts en pause : ne pas les exécuter.

3. Dans **Authentication > Providers**, activez Email

4. Copiez URL + clé `anon` depuis **Settings > API**



### 2. Frontend



```bash

cd frontend

cp .env.example .env.local

# Renseigner NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY, NEXT_PUBLIC_API_URL

npm install

npm run dev

```



### 3. Backend



```bash

cd backend

python -m venv venv

venv\Scripts\activate

pip install -r requirements.txt

cp .env.example .env

# Laisser GOOGLE_GEMINI_API_KEY vide pour le mode démo; régler FRONTEND_URL en production
uvicorn app.main:app --reload --port 8000

```



### 4. Déploiement



- **Frontend** : connectez le repo à Vercel, root `frontend/`, ajoutez les variables d'environnement

- **Backend** : déployez sur Render avec `render.yaml` (tier gratuit)

- **Supabase** : déjà hébergé gratuitement



## Alertes

Sans service externe : quand l'application est ouverte, Realtime signale les changements.
- **Agriculteur** : nouvelle commande payée → son, vibration, bandeau et phrase dite (wolof si les clips existent).
- **Livreur validé** : nouvelle mission libre → son, vibration et phrase dite.
- **Acheteur** : commande confirmée, en route, livrée ou annulée → son court et bandeau.

Si le navigateur bloque encore le son, un bouton 🔇 « Touchez ici pour entendre les alertes » s'affiche.
Le bouton 📳 « Activer les alertes » autorise aussi les notifications du téléphone quand Bana-Bana
est ouvert en arrière-plan. Si le téléphone a fermé l'application, rien n'arrive : il faudrait des
notifications « push » (serveur et clés dédiées), laissées pour plus tard.

`NEXT_PUBLIC_SUPPORT_PHONE` (facultatif, public) affiche des boutons 📞 « Appeler l'équipe » pour le livreur
refusé et sur une annonce masquée.

## Espace équipe

La page `/equipe` sert à l'équipe Bana-Bana : valider ou refuser les livreurs (un livreur
non validé ne voit aucune mission) et masquer une annonce (motif montré à l'agriculteur).
Un membre de l'équipe est un compte ordinaire du site, ajouté dans l'éditeur SQL de Supabase :

```sql
INSERT INTO public.staff (user_id)
SELECT id FROM auth.users WHERE email = 'adresse@exemple.sn';
```

Le lien « Équipe » apparaît alors dans l'en-tête. Toutes les actions sont revérifiées en base
(`is_staff()`) ; retirer quelqu'un : `DELETE FROM public.staff WHERE user_id = '…';`.

L'onglet « Commandes » liste les problèmes signalés par les acheteurs (72 h après la livraison),
avec les téléphones de l'acheteur, de l'agriculteur et du livreur, et un bouton pour annuler les
commandes en souffrance : sans réponse du vendeur depuis 48 h, ou sans livreur 72 h après la
confirmation (stock rendu, paiement simulé remboursé).

Pour que ce nettoyage se fasse tout seul, activez l'extension **pg_cron** (Database > Extensions)
puis exécutez une fois :

```sql
SELECT cron.schedule('bana-expire-orders', '*/30 * * * *', 'SELECT public.expire_stale_orders()');
```

Les numéros de téléphone sont ramenés au format `+221XXXXXXXXX` (`users_normalize_phone`).
Les anciens numéros invalides restent tels quels (ils devront être corrigés pour le paiement) ;
pour les repérer :
`SELECT id, nom, telephone FROM public.users WHERE telephone IS NOT NULL AND telephone !~ '^\+221';`

## Structure



```

bana-bana/

├── frontend/src/

│   ├── app/              # Pages par rôle + auth

│   ├── components/       # UI (farmer, buyer, delivery, messaging)

│   ├── contexts/         # AuthContext

│   └── lib/              # Supabase, API, i18n Wolof

├── backend/app/          # FastAPI (vision, speech)

└── supabase/             # SQL schema, triggers, storage, realtime

```



## Variables d'environnement



| Variable | Où | Description |
|----------|-----|-------------|
| `NEXT_PUBLIC_SUPABASE_URL` | Frontend | URL projet Supabase |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Frontend | Clé publique anon |
| `NEXT_PUBLIC_API_URL` | Frontend | URL API FastAPI |
| `NEXT_PUBLIC_FIELD_TEST` | Frontend | `1` uniquement pour le test terrain : mesures pseudonymes des participants inscrits (`docs/TEST_TERRAIN.md`) |
| `SUPABASE_URL`, `SUPABASE_ANON_KEY` | Backend | Obligatoires : vérification des sessions sur les routes IA |
| `SUPABASE_SERVICE_KEY` | Backend | Secrète : création de commandes |
| `GOOGLE_GEMINI_API_KEY` | Backend | Photo et extraction de produit (sans clé : mode démo signalé) |
| `GEMINI_MODEL`, `GEMINI_TIMEOUT_SECONDS` | Backend | Modèle Gemini (défaut `gemini-flash-latest`) et délai |
| `AI_RATE_LIMIT_PER_HOUR` | Backend | Appels IA par personne et par heure (défaut 30) |
| `ASR_PROVIDER_FR`, `ASR_PROVIDER_WO` | Backend | Transcription par langue (`whisper`, `gemini`, `huggingface`, `none`) |
| `HF_ASR_ENDPOINT_URL`, `HF_API_TOKEN` | Backend | Modèle wolof hébergé sur Hugging Face (optionnel) |
| `GOOGLE_MAPS_API_KEY` | Backend | Facultatif : distance routière exacte. Sans clé, distance estimée (vol d’oiseau × 1,35) |
| `FRONTEND_URL` | Backend | Origine autorisée par CORS |
| `ASR_TIMEOUT_SECONDS` | Backend | Délai du fournisseur Hugging Face (Gemini suit `GEMINI_TIMEOUT_SECONDS`) |
| `PAYMENT_MODE` | Backend | `disabled` (production) ou `demo` (simulation, aucun argent réel) |
| `WHISPER_MODEL` | Backend | Modèle Whisper local, français uniquement (défaut : tiny) |

## Langues et voix

L'interface propose le français et le wolof, avec une structure de messages extensible à d'autres langues ouest-africaines. Les textes wolof sont provisoires et doivent être relus par un locuteur natif avant publication.

La lecture vocale du navigateur ne parle wolof que si le téléphone a une voix wolof ; jamais une voix française ne lit du wolof (sinon le texte reste affiché, en attendant des clips préenregistrés). La reconnaissance vocale du navigateur est utilisée en français. Whisper ne prend pas en charge le wolof : la voix wolof passera par le fournisseur choisi au banc d'essai (`ASR_PROVIDER_WO`) ; en attendant, l'interface oriente vers la photo et les images de produits. En wolof, les prix dits en dërëm (1 dërëm = 5 francs CFA) sont convertis en francs CFA. L'extraction du nom, de la quantité et du prix passe par `POST /api/voice/parse-product`; sans clé Gemini, le backend utilise un parseur simple de démonstration.



## Licence



Open source — usage gratuit.
