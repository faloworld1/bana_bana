"use client";

import { useState } from "react";
import { Delivery, DeliveryStatus } from "@/lib/types";
import { FR } from "@/lib/i18n";

const STATUS_PRESENTATION: Record<DeliveryStatus, { label: string; className: string }> = {
  disponible: { label: "Disponible", className: "bg-bana-green/10 text-bana-green" },
  acceptee: { label: "Acceptée", className: "bg-bana-orange/10 text-bana-orange" },
  en_cours: { label: FR.inDelivery, className: "bg-bana-orange/10 text-bana-orange" },
  terminee: { label: FR.delivered, className: "bg-bana-green/10 text-bana-green" },
  annulee: { label: FR.cancelled, className: "bg-red-100 text-red-700" },
};

interface Props {
  delivery: Delivery;
  onAccept?: () => void;
  onStart?: () => void;
  onComplete?: (code: string) => void;
  showActions?: boolean;
}

export default function DeliveryCard({
  delivery,
  onAccept,
  onStart,
  onComplete,
  showActions = false,
}: Props) {
  const [deliveryCode, setDeliveryCode] = useState("");
  const order = delivery.order;
  const product = order?.product;
  const status = STATUS_PRESENTATION[delivery.statut];

  return (
    <div className="bg-white rounded-2xl shadow-sm p-4 space-y-2">
      <div className="flex justify-between items-start">
        <div>
          <h3 className="font-bold">{product?.nom || "Produit"}</h3>
          <p className="text-sm text-gray-500">
            {delivery.adresse_depart} → {delivery.adresse_arrivee}
          </p>
        </div>
        <span className={`text-xs px-2 py-1 rounded-full font-medium ${status.className}`}>
          {status.label}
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
            <div className="w-full space-y-2">
              <label className="block text-sm font-medium" htmlFor={`delivery-code-${delivery.id}`}>
                {FR.enterDeliveryCode}
              </label>
              <input
                id={`delivery-code-${delivery.id}`}
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                pattern="[0-9]{4}"
                maxLength={4}
                value={deliveryCode}
                onChange={(event) => setDeliveryCode(event.target.value.replace(/\D/g, "").slice(0, 4))}
                className="w-full rounded-xl border px-4 py-3 text-center text-xl tracking-[0.4em]"
              />
              <button
                type="button"
                disabled={!/^[0-9]{4}$/.test(deliveryCode)}
                onClick={() => onComplete(deliveryCode)}
                className="w-full bg-bana-earth text-white py-2 rounded-xl font-semibold text-sm disabled:opacity-50"
              >
                {FR.complete}
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
