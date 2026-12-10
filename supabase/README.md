# Configuration Supabase — Bana-Bana

## Étapes d'installation

### 1. Créer le projet Supabase

1. Allez sur [supabase.com](https://supabase.com) et créez un projet gratuit
2. Notez l'URL du projet et les clés API (anon + service_role)

### 2. Exécuter les scripts SQL

Dans **SQL Editor** de Supabase, exécutez dans l'ordre :

1. `schema.sql` — Tables, index, RLS, triggers
2. `storage.sql` — Bucket `product-photos` et policies
3. `triggers.sql` — Fonctions transactionnelles et transitions de commandes/livraisons
4. `realtime.sql` — Publication des messages
5. `migrations/20261107190000_secure_marketplace_writes.sql`
6. `migrations/20261107191000_demo_escrow_and_delivery_quotes.sql`
7. `migrations/20261210120000_farmer_refuse_order.sql` — refus d’une commande par l’agriculteur (`refuse_order`)

À la confirmation d’une commande, un OTP à 4 chiffres est créé. Seul l’acheteur
peut lire ce code; après 5 saisies incorrectes, sa validation est bloquée pendant
15 minutes.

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
SUPABASE_ANON_KEY=... (clé publique anon)
SUPABASE_SERVICE_KEY=eyJ... (service_role — secret!)
GOOGLE_MAPS_API_KEY=... (clé Routes API — secret, côté serveur)
PAYMENT_MODE=demo (local uniquement; aucun paiement réel)
```

Le navigateur demande explicitement la position GPS de l’agriculteur et de
l’acheteur. Seules les coordonnées sont envoyées à Google Routes; les adresses
texte ne lui sont pas transmises. Le barème simulé est `500 CFA + 100 CFA/km +
100 CFA/kg`; la commission de 5 % porte sur les produits uniquement. La
simulation crédite les portefeuilles après validation OTP, sans mouvement
d’argent réel ni retrait.

## Tables créées

| Table | Description |
|-------|-------------|
| `users` | Profils (agriculteur, acheteur, livreur) |
| `products` | Annonces produits agricoles |
| `orders` | Commandes acheteurs |
| `deliveries` | Missions livreurs |
| `delivery_codes` | OTP de livraison (lecture acheteur uniquement) |
| `messages` | Messagerie entre utilisateurs |
| `ratings` | Notation des vendeurs |

## Rôles utilisateur

Le rôle est défini à l'inscription via `raw_user_meta_data.role` :
- `agriculteur`
- `acheteur`
- `livreur`

### Mise à jour d'une base existante

Sur une base ayant déjà reçu les anciens scripts, exécutez uniquement
`migrations/20261107190000_secure_marketplace_writes.sql` dans le SQL Editor.
Cette migration ferme les écritures directes des commandes et livraisons; le
frontend doit être mis à jour en même temps pour utiliser les fonctions RPC.
Exécutez ensuite `migrations/20261107191000_demo_escrow_and_delivery_quotes.sql`.
Puis `migrations/20261210120000_farmer_refuse_order.sql` (sans elle, le bouton « Refuser » des agriculteurs échoue).
Les commandes déjà présentes sont marquées comme historiques et ne génèrent
aucun crédit de portefeuille. Ne réexécutez pas `schema.sql` sur une base existante.
