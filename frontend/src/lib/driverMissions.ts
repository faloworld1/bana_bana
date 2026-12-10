import type { Delivery, Order, VehicleType } from "./types";

/** Ligne renvoyée par la fonction SQL available_missions (sans GPS ni identité de l'acheteur). */
export interface AvailableMissionRow {
  id: string;
  statut: Delivery["statut"];
  adresse_depart: string | null;
  adresse_arrivee: string | null;
  vehicule_requis: VehicleType | null;
  created_at: string;
  quantite: number | string;
  frais_livraison_xof: number | string | null;
  produit_nom: string | null;
  produit_commune: string | null;
}

/** Mission libre → forme commune aux cartes (la commande n'est que partiellement connue). */
export function missionFromRow(row: AvailableMissionRow): Delivery {
  const order = {
    quantite: Number(row.quantite),
    frais_livraison_xof: row.frais_livraison_xof == null ? undefined : Number(row.frais_livraison_xof),
    product: { nom: row.produit_nom ?? "", commune: row.produit_commune },
  } as unknown as Order;
  return {
    id: row.id,
    order_id: "",
    livreur_id: null,
    statut: row.statut,
    adresse_depart: row.adresse_depart,
    adresse_arrivee: row.adresse_arrivee,
    vehicule_requis: row.vehicule_requis,
    created_at: row.created_at,
    order,
  };
}

export type DriverErrorKey = "vehicleMissing" | "vehicleTooSmall" | "driverMissionTaken" | "driverActionFailed";

/** Erreur des fonctions SQL → clé de message simple (jamais le texte technique de la base). */
export function rpcErrorKey(error: { message?: string; hint?: string | null }): DriverErrorKey {
  if (error.hint === "vehicle_missing") return "vehicleMissing";
  if (error.hint === "vehicle_too_small") return "vehicleTooSmall";
  if (error.message?.includes("plus disponible")) return "driverMissionTaken";
  return "driverActionFailed";
}
