"use client";

import { Delivery } from "@/lib/types";
import { FR } from "@/lib/i18n";

const STATUS_LABELS: Record<string, string> = {
  disponible: "Disponible",
  acceptee: "Acceptée",
  en_cours: FR.inDelivery,
  terminee: FR.delivered,
  annulee: FR.cancelled,
};

interface Props {
  delivery: Delivery;
  onAccept?: () => void;
  onStart?: () => void;
  onComplete?: () => void;
  showActions?: boolean;
}

export default function DeliveryCard({
  delivery,
  onAccept,
  onStart,
  onComplete,
  showActions = false,
}: Props) {
  const order = delivery.order;
  const product = order?.product;

  return (
    <div className="bg-white rounded-2xl shadow-sm p-4 space-y-2">
      <div className="flex justify-between items-start">
        <div>
          <h3 className="font-bold">{product?.nom || "Produit"}</h3>
          <p className="text-sm text-gray-500">
            {delivery.adresse_depart} → {delivery.adresse_arrivee}
          </p>
        </div>
        <span className="text-xs bg-bana-green/10 text-bana-green px-2 py-1 rounded-full font-medium">
          {STATUS_LABELS[delivery.statut]}
        </span>
      </div>

      {order && (
        <p className="text-sm">
          {order.quantite} kg · {order.prix_total} CFA
        </p>
      )}

      {showActions && (
        <div className="flex gap-2 pt-2">
          {delivery.statut === "disponible" && onAccept && (
            <button
              onClick={onAccept}
              className="flex-1 bg-bana-green text-white py-2 rounded-xl font-semibold text-sm"
            >
              {FR.accept}
            </button>
          )}
          {delivery.statut === "acceptee" && onStart && (
            <button
              onClick={onStart}
              className="flex-1 bg-bana-orange text-white py-2 rounded-xl font-semibold text-sm"
            >
              {FR.start}
            </button>
          )}
          {delivery.statut === "en_cours" && onComplete && (
            <button
              onClick={onComplete}
              className="flex-1 bg-bana-earth text-white py-2 rounded-xl font-semibold text-sm"
            >
              {FR.complete}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
