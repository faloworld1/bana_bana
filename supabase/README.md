# Configuration Supabase — Bana-Bana

## Étapes d'installation

### 1. Créer le projet Supabase

1. Allez sur [supabase.com](https://supabase.com) et créez un projet gratuit
2. Notez l'URL du projet et les clés API (anon + service_role)

### 2. Exécuter les scripts SQL

Dans **SQL Editor** de Supabase, exécutez dans l'ordre :

1. `schema.sql` — Tables, index, RLS, triggers
2. `storage.sql` — Bucket `product-photos` et policies

### 3. Configurer l'authentification

Dans **Authentication > Providers** :
- Activez **Email** (ou Phone pour le Sénégal)
- Dans **URL Configuration**, ajoutez `http://localhost:3000` et votre URL Vercel

### 4. Variables d'environnement

Copiez dans `frontend/.env.local` :
```
NEXT_PUBLIC_SUPABASE_URL=https://xxx.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=eyJ...
```

Copiez dans `backend/.env` :
```
SUPABASE_URL=https://xxx.supabase.co
SUPABASE_SERVICE_KEY=eyJ... (service_role — secret!)
```

## Tables créées

| Table | Description |
|-------|-------------|
| `users` | Profils (agriculteur, acheteur, livreur) |
| `products` | Annonces produits agricoles |
| `orders` | Commandes acheteurs |
| `deliveries` | Missions livreurs |
| `messages` | Messagerie entre utilisateurs |
| `ratings` | Notation des vendeurs |

## Rôles utilisateur

Le rôle est défini à l'inscription via `raw_user_meta_data.role` :
- `agriculteur`
- `acheteur`
- `livreur`
