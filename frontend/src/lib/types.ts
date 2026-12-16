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
  montant_produits?: number;
  frais_livraison_xof?: number;
  distance_livraison_m?: number | null;
  paiement_statut?: "legacy" | "non_paye" | "escrowe_demo" | "libere_demo" | "rembourse_demo";
  statut: OrderStatus;
  adresse_livraison?: string | null;
  notes?: string | null;
  created_at?: string;
  updated_at?: string;
  product?: Product;
  acheteur?: User;
}

/** Problème signalé par l’acheteur après livraison (migration 20261215140000). */
export interface OrderIssue {
  order_id: string;
  motif: "qualite" | "quantite" | "autre";
  description?: string | null;
  statut: "ouvert" | "resolu";
  resolution?: string | null;
  created_at?: string;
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
  /** Véhicule le plus petit qui convient au poids (migration 20261210150000). */
  vehicule_requis?: VehicleType | null;
  /** Positions copiées à l'acceptation : visibles du seul livreur de la mission. */
  latitude_depart?: number | null;
  longitude_depart?: number | null;
  latitude_arrivee?: number | null;
  longitude_arrivee?: number | null;
  order?: Order;
}

export type VehicleType = "tiak_tiak" | "voiture" | "camion";

export interface DriverVehicle {
  user_id: string;
  type: VehicleType;
  capacite_kg: number;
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

export type ProductCategoryId = "legumes" | "fruits" | "cereales" | "tubercules" | "epices" | "autres";
export type VisionQuality = "bonne" | "moyenne" | "faible";
export type VisionRipeness = "vert" | "mur" | "trop_mur";
export type VisionDefect = "taches" | "meurtrissures" | "moisissure" | "insectes" | "fletri" | "casse";

/** Réponse de POST /api/vision/identify (ProductIdentification côté backend). */
export interface VisionResult {
  est_produit_agricole: boolean;
  nom: string;
  nom_wolof: string;
  categorie: ProductCategoryId;
  confiance: number;
  qualite: VisionQuality | null;
  maturite: VisionRipeness | null;
  defauts: VisionDefect[];
  demo: boolean;
}
