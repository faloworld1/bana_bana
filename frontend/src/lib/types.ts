export type UserRole = "agriculteur" | "acheteur" | "livreur";
export type ProductStatus = "disponible" | "epuise" | "reserve";
export type OrderStatus =
  | "en_attente"
  | "confirmee"
  | "en_livraison"
  | "livree"
  | "annulee";
export type DeliveryStatus =
  | "disponible"
  | "acceptee"
  | "en_cours"
  | "terminee"
  | "annulee";

export interface User {
  id: string;
  role: UserRole;
  nom: string;
  telephone?: string | null;
  commune?: string | null;
  avatar_url?: string | null;
  note_moyenne?: number;
  nombre_notes?: number;
}

export interface Product {
  id: string;
  user_id: string;
  nom: string;
  categorie: string;
  prix_kg: number;
  quantite: number;
  unite?: string;
  photo_url?: string | null;
  localisation: string;
  commune?: string | null;
  region?: string | null;
  statut: ProductStatus;
  description?: string | null;
  created_at?: string;
  vendeur?: User;
}

export interface Order {
  id: string;
  product_id: string;
  acheteur_id: string;
  quantite: number;
  prix_total: number;
  statut: OrderStatus;
  adresse_livraison?: string | null;
  notes?: string | null;
  created_at?: string;
  product?: Product;
  acheteur?: User;
}

export interface Delivery {
  id: string;
  order_id: string;
  livreur_id?: string | null;
  statut: DeliveryStatus;
  adresse_depart?: string | null;
  adresse_arrivee?: string | null;
  date_acceptation?: string | null;
  date_livraison?: string | null;
  created_at?: string;
  order?: Order;
}

export interface Message {
  id: string;
  sender_id: string;
  receiver_id: string;
  order_id?: string | null;
  contenu: string;
  lu: boolean;
  timestamp: string;
  sender?: User;
}

export interface Rating {
  id: string;
  order_id: string;
  acheteur_id: string;
  vendeur_id: string;
  note: number;
  commentaire?: string | null;
}

export interface VisionResult {
  nom: string;
  nom_wolof?: string;
  categorie: string;
  confiance?: number;
  demo?: boolean;
}

export interface RoleCardConfig {
  role: UserRole;
  title: string;
  subtitle: string;
  description: string;
  href: string;
  icon: "farmer" | "buyer" | "delivery";
  color: string;
}
