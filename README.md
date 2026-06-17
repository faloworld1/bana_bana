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

- Saisie vocale Wolof (Whisper local)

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



### 1. Supabase



1. Créez un projet sur [supabase.com](https://supabase.com)

2. Exécutez dans l'ordre dans **SQL Editor** :

   - `supabase/schema.sql`

   - `supabase/storage.sql`

   - `supabase/triggers.sql`

   - `supabase/realtime.sql`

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

# Renseigner GOOGLE_GEMINI_API_KEY (optionnel, mode démo sans clé)

uvicorn app.main:app --reload --port 8000

```



### 4. Déploiement



- **Frontend** : connectez le repo à Vercel, root `frontend/`, ajoutez les variables d'environnement

- **Backend** : déployez sur Render avec `render.yaml` (tier gratuit)

- **Supabase** : déjà hébergé gratuitement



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

| `GOOGLE_GEMINI_API_KEY` | Backend | Identification produits (optionnel) |

| `SUPABASE_SERVICE_KEY` | Backend | Clé service (admin) |



## Licence



Open source — usage gratuit.

