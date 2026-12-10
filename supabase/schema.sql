-- Bana-Bana — Schéma Supabase
-- Exécuter dans l'éditeur SQL de Supabase

-- Extension UUID
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- Types énumérés
CREATE TYPE user_role AS ENUM ('agriculteur', 'acheteur', 'livreur');
CREATE TYPE product_status AS ENUM ('disponible', 'epuise', 'reserve');
CREATE TYPE order_status AS ENUM ('en_attente', 'confirmee', 'en_livraison', 'livree', 'annulee');
CREATE TYPE delivery_status AS ENUM ('disponible', 'acceptee', 'en_cours', 'terminee', 'annulee');

-- Table users (profil étendu de auth.users)
CREATE TABLE public.users (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  role user_role NOT NULL,
  nom TEXT NOT NULL,
  telephone TEXT,
  commune TEXT,
  avatar_url TEXT,
  note_moyenne DECIMAL(3, 2) DEFAULT 0 CHECK (note_moyenne >= 0 AND note_moyenne <= 5),
  nombre_notes INTEGER DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Table products
CREATE TABLE public.products (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  nom TEXT NOT NULL,
  categorie TEXT NOT NULL,
  prix_kg DECIMAL(10, 2) NOT NULL CHECK (prix_kg > 0),
  quantite DECIMAL(10, 2) NOT NULL CHECK (quantite >= 0),
  unite TEXT DEFAULT 'kg',
  photo_url TEXT,
  localisation TEXT NOT NULL,
  commune TEXT,
  region TEXT,
  statut product_status DEFAULT 'disponible',
  description TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Table orders
CREATE TABLE public.orders (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE RESTRICT,
  acheteur_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  quantite DECIMAL(10, 2) NOT NULL CHECK (quantite > 0),
  prix_total DECIMAL(10, 2) NOT NULL,
  statut order_status DEFAULT 'en_attente',
  adresse_livraison TEXT,
  notes TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Table deliveries
CREATE TABLE public.deliveries (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  order_id UUID NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  livreur_id UUID REFERENCES public.users(id) ON DELETE SET NULL,
  statut delivery_status DEFAULT 'disponible',
  adresse_depart TEXT,
  adresse_arrivee TEXT,
  latitude_depart DECIMAL(10, 8),
  longitude_depart DECIMAL(11, 8),
  latitude_arrivee DECIMAL(10, 8),
  longitude_arrivee DECIMAL(11, 8),
  date_acceptation TIMESTAMPTZ,
  date_livraison TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Code confidentiel, lisible uniquement par l'acheteur de la commande.
CREATE TABLE public.delivery_codes (
  order_id UUID PRIMARY KEY REFERENCES public.orders(id) ON DELETE CASCADE,
  acheteur_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  code CHAR(4) NOT NULL CHECK (code ~ '^[0-9]{4}$'),
  failed_attempts SMALLINT NOT NULL DEFAULT 0 CHECK (failed_attempts BETWEEN 0 AND 5),
  blocked_until TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Table messages
CREATE TABLE public.messages (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  sender_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  receiver_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  order_id UUID REFERENCES public.orders(id) ON DELETE SET NULL,
  contenu TEXT NOT NULL,
  lu BOOLEAN DEFAULT FALSE,
  timestamp TIMESTAMPTZ DEFAULT NOW()
);

-- Table ratings (notation vendeur)
CREATE TABLE public.ratings (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  order_id UUID NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  acheteur_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  vendeur_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  note INTEGER NOT NULL CHECK (note >= 1 AND note <= 5),
  commentaire TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE (order_id, acheteur_id)
);

-- Index pour performances
CREATE INDEX idx_products_user_id ON public.products(user_id);
CREATE INDEX idx_products_categorie ON public.products(categorie);
CREATE INDEX idx_products_commune ON public.products(commune);
CREATE INDEX idx_products_statut ON public.products(statut);
CREATE INDEX idx_orders_acheteur ON public.orders(acheteur_id);
CREATE INDEX idx_orders_product ON public.orders(product_id);
CREATE INDEX idx_deliveries_livreur ON public.deliveries(livreur_id);
CREATE INDEX idx_deliveries_statut ON public.deliveries(statut);
CREATE INDEX idx_messages_sender ON public.messages(sender_id);
CREATE INDEX idx_messages_receiver ON public.messages(receiver_id);
CREATE INDEX idx_messages_timestamp ON public.messages(timestamp DESC);

-- Trigger updated_at
CREATE OR REPLACE FUNCTION update_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER users_updated_at BEFORE UPDATE ON public.users
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();
CREATE TRIGGER products_updated_at BEFORE UPDATE ON public.products
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();
CREATE TRIGGER orders_updated_at BEFORE UPDATE ON public.orders
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();
CREATE TRIGGER deliveries_updated_at BEFORE UPDATE ON public.deliveries
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();

-- Fonction : créer profil utilisateur à l'inscription
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO public.users (id, role, nom, telephone, commune)
  VALUES (
    NEW.id,
    COALESCE((NEW.raw_user_meta_data->>'role')::public.user_role, 'acheteur'),
    COALESCE(NEW.raw_user_meta_data->>'nom', NEW.email),
    NEW.raw_user_meta_data->>'telephone',
    NEW.raw_user_meta_data->>'commune'
  );
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = '';

CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- Row Level Security
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.deliveries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.delivery_codes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ratings ENABLE ROW LEVEL SECURITY;

REVOKE INSERT, UPDATE, DELETE ON TABLE public.orders FROM PUBLIC, anon, authenticated;
REVOKE INSERT, UPDATE, DELETE ON TABLE public.deliveries FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.delivery_codes FROM PUBLIC, anon, authenticated;
GRANT SELECT (order_id, code, created_at)
  ON TABLE public.delivery_codes TO authenticated;

-- Public profile fields are readable; contact details stay private.
REVOKE ALL ON TABLE public.users FROM PUBLIC, anon, authenticated;
GRANT SELECT (id, role, nom, commune, avatar_url, note_moyenne, nombre_notes, created_at, updated_at)
  ON TABLE public.users TO anon, authenticated;
GRANT UPDATE (nom, telephone, commune, avatar_url)
  ON TABLE public.users TO authenticated;

-- Policies users
CREATE POLICY "Users can view public profile fields"
  ON public.users FOR SELECT USING (true);

CREATE POLICY "Users can update own profile"
  ON public.users FOR UPDATE USING (auth.uid() = id);

-- Policies products
CREATE POLICY "Anyone can view products"
  ON public.products FOR SELECT USING (true);

CREATE POLICY "Agriculteurs can insert own products"
  ON public.products FOR INSERT
  WITH CHECK (
    auth.uid() = user_id
    AND EXISTS (
      SELECT 1 FROM public.users u
      WHERE u.id = auth.uid() AND u.role = 'agriculteur'
    )
  );

CREATE POLICY "Agriculteurs can update own products"
  ON public.products FOR UPDATE
  USING (
    auth.uid() = user_id
    AND EXISTS (
      SELECT 1 FROM public.users u
      WHERE u.id = auth.uid() AND u.role = 'agriculteur'
    )
  )
  WITH CHECK (
    auth.uid() = user_id
    AND EXISTS (
      SELECT 1 FROM public.users u
      WHERE u.id = auth.uid() AND u.role = 'agriculteur'
    )
  );

CREATE POLICY "Agriculteurs can delete own products"
  ON public.products FOR DELETE
  USING (
    auth.uid() = user_id
    AND EXISTS (
      SELECT 1 FROM public.users u
      WHERE u.id = auth.uid() AND u.role = 'agriculteur'
    )
  );

-- Policies orders
CREATE POLICY "Users can view own orders"
  ON public.orders FOR SELECT
  USING (auth.uid() = acheteur_id OR auth.uid() IN (
    SELECT user_id FROM public.products WHERE id = product_id
  ));

-- Policies deliveries
CREATE POLICY "Livreurs can view available deliveries"
  ON public.deliveries FOR SELECT
  USING (
    livreur_id = auth.uid()
    OR (
      statut = 'disponible'
      AND EXISTS (
        SELECT 1 FROM public.users u
        WHERE u.id = auth.uid() AND u.role = 'livreur'
      )
    )
  );

CREATE POLICY "Buyers can view their delivery codes"
  ON public.delivery_codes FOR SELECT
  USING (auth.uid() = acheteur_id);

-- Policies messages
CREATE POLICY "Users can view own messages"
  ON public.messages FOR SELECT
  USING (auth.uid() = sender_id OR auth.uid() = receiver_id);

CREATE POLICY "Users can send messages"
  ON public.messages FOR INSERT
  WITH CHECK (auth.uid() = sender_id);

CREATE POLICY "Receivers can mark messages read"
  ON public.messages FOR UPDATE
  USING (auth.uid() = receiver_id);

-- Policies ratings
CREATE POLICY "Anyone can view ratings"
  ON public.ratings FOR SELECT USING (true);

CREATE POLICY "Acheteurs can rate delivered orders"
  ON public.ratings FOR INSERT
  WITH CHECK (
    auth.uid() = acheteur_id
    AND EXISTS (
      SELECT 1 FROM public.users u
      WHERE u.id = auth.uid() AND u.role = 'acheteur'
    )
    AND EXISTS (
      SELECT 1
      FROM public.orders o
      JOIN public.products p ON p.id = o.product_id
      WHERE o.id = order_id
        AND o.acheteur_id = auth.uid()
        AND o.statut = 'livree'
        AND p.user_id = vendeur_id
    )
  );

-- Storage bucket (à créer manuellement dans Supabase Dashboard)
-- Nom: product-photos
-- Public: true (lecture)
-- Taille max: 2MB (images compressées pour 3G)

-- Catégories de produits (référence)
COMMENT ON TABLE public.products IS 'Catégories: legumes, fruits, cereales, tubercules, epices, autres';
