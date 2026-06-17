-- Bana-Bana Supabase schema
-- Users table
create table if not exists users (
  id uuid primary key default gen_random_uuid(),
  role text not null check (role in ('agriculteur','acheteur','livreur')),
  nom text,
  telephone text,
  commune text,
  created_at timestamptz default now()
);

-- Products table
create table if not exists products (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references users(id) on delete cascade,
  nom text,
  categorie text,
  prix_kg numeric,
  quantite numeric,
  photo_url text,
  localisation text,
  statut text default 'disponible',
  created_at timestamptz default now()
);

-- Orders table
create table if not exists orders (
  id uuid primary key default gen_random_uuid(),
  product_id uuid references products(id) on delete set null,
  acheteur_id uuid references users(id) on delete set null,
  quantite numeric,
  statut text default 'en_attente',
  created_at timestamptz default now()
);

-- Deliveries table
create table if not exists deliveries (
  id uuid primary key default gen_random_uuid(),
  order_id uuid references orders(id) on delete cascade,
  livreur_id uuid references users(id) on delete set null,
  statut text default 'disponible',
  created_at timestamptz default now()
);

-- Messages table
create table if not exists messages (
  id uuid primary key default gen_random_uuid(),
  sender_id uuid references users(id) on delete set null,
  receiver_id uuid references users(id) on delete set null,
  contenu text,
  timestamp timestamptz default now()
);

-- Indexes for common queries
create index if not exists idx_products_categorie on products(categorie);
create index if not exists idx_products_localisation on products(localisation);
create index if not exists idx_users_commune on users(commune);
