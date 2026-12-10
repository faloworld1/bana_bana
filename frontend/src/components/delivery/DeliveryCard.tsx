"use client";

import { useState } from "react";
import type { Delivery, DeliveryStatus } from "@/lib/types";
import { getAppMessages } from "@/lib/i18n";
import { useLocale } from "@/contexts/LocaleContext";
import CodeKeypad from "@/components/delivery/CodeKeypad";
import { vehicleIcon } from "@/components/delivery/DriverVehicleSetup";
import { missionElementId } from "@/components/delivery/DriverAssistant";
import { CallButtons, ListenButton } from "@/components/delivery/MissionTools";

const STATUS_STYLE: Record<DeliveryStatus, { icon: string; className: string }> = {
  disponible: { icon: "🟢", className: "bg-bana-green/10 text-bana-green" },
  acceptee: { icon: "🤝", className: "bg-amber-100 text-amber-900" },
  en_cours: { icon: "➡️", className: "bg-amber-100 text-amber-900" },
  terminee: { icon: "✅", className: "bg-bana-green/10 text-bana-green" },
  annulee: { icon: "❌", className: "bg-red-100 text-red-700" },
};

/** Lien d'itinéraire : ouvre l'application de cartes du téléphone. */
function directionsUrl(latitude?: number | null, longitude?: number | null): string | null {
  if (latitude == null || longitude == null) return null;
  return `https://www.google.com/maps/dir/?api=1&destination=${latitude},${longitude}`;
}

interface Props {
  delivery: Delivery;
  /** Charge maximale du véhicule du livreur : une mission plus lourde ne peut pas être acceptée. */
  capacityKg?: number | null;
  onAccept?: () => void;
  onStart?: () => void;
  onComplete?: (code: string) => void;
  busy?: boolean;
  showActions?: boolean;
  /** Ouvert par l'assistant vocal (« je suis arrivé ») ; code prérempli s'il a été dicté. */
  arrived?: boolean;
  spokenCode?: string;
  /** Code refusé par la base : affiché et dit dans le clavier ; `codeErrorAt` vide le code saisi. */
  codeError?: string;
  codeErrorAt?: number;
  /** Appui sur « Je suis arrivé » (mesure du test terrain). */
  onArrive?: () => void;
}

export default function DeliveryCard({
  delivery,
  capacityKg,
  onAccept,
  onStart,
  onComplete,
  busy = false,
  showActions = false,
  arrived: arrivedByVoice = false,
  spokenCode,
  codeError,
  codeErrorAt,
  onArrive,
}: Props) {
  const { locale } = useLocale();
  const messages = getAppMessages(locale);
  const [arrivedByTap, setArrived] = useState(false);
  const arrived = arrivedByTap || arrivedByVoice;
  const order = delivery.order;
  const status = STATUS_STYLE[delivery.statut];
  const pending = busy ? (
    <>
      <span aria-hidden="true">⏳ </span>
      {messages.driverSending}
    </>
  ) : null;
  const weight = order ? Number(order.quantite) : null;
  const tooHeavy = capacityKg != null && weight != null && weight > capacityKg;
  const pickupUrl = directionsUrl(delivery.latitude_depart, delivery.longitude_depart);
  const dropoffUrl = directionsUrl(delivery.latitude_arrivee, delivery.longitude_arrivee);
  const navigationUrl = delivery.statut === "acceptee" ? pickupUrl : delivery.statut === "en_cours" ? dropoffUrl : null;

  return (
    <article id={missionElementId(delivery.id)} className={`space-y-3 rounded-2xl bg-white p-4 shadow-sm ${tooHeavy ? "border-2 border-amber-400" : ""}`}>
      <div className="flex items-start justify-between gap-2">
        {showActions && <ListenButton delivery={delivery} />}
        <h3 className="min-w-0 flex-1 text-xl font-bold">{order?.product?.nom ?? "📦"}</h3>
        <span className={`rounded-full px-3 py-1 text-base font-semibold ${status.className}`}>
          <span aria-hidden="true">{status.icon} </span>
          {messages[`deliveryStatus_${delivery.statut}`]}
        </span>
      </div>

      <ul className="space-y-1 text-base">
        <li>
          <span aria-hidden="true">📍 </span>
          <span className="font-semibold">{messages.driverPickup} :</span>{" "}
          {delivery.adresse_depart ?? order?.product?.commune ?? "—"}
        </li>
        <li>
          <span aria-hidden="true">🏠 </span>
          <span className="font-semibold">{messages.driverDropoff} :</span> {delivery.adresse_arrivee ?? "—"}
        </li>
        {weight != null && (
          <li className="text-lg font-bold">
            <span aria-hidden="true">{vehicleIcon(delivery.vehicule_requis)} ⚖️ </span>
            {weight.toLocaleString("fr-FR")} kg
            {order?.frais_livraison_xof ? (
              <span className="ml-3 text-bana-green">
                <span aria-hidden="true">💰 </span>
                {Number(order.frais_livraison_xof).toLocaleString("fr-FR")} F
              </span>
            ) : null}
          </li>
        )}
      </ul>

      {showActions && (
        <div className="space-y-2">
          {(delivery.statut === "acceptee" || delivery.statut === "en_cours") && (
            <CallButtons deliveryId={delivery.id} />
          )}
          {navigationUrl && (
            <a
              href={navigationUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="flex min-h-14 w-full items-center justify-center rounded-xl bg-blue-600 text-lg font-bold text-white"
            >
              <span aria-hidden="true">🧭 </span>
              {messages.driverNavigate}
            </a>
          )}

          {delivery.statut === "disponible" && onAccept && (
            tooHeavy ? (
              <p className="rounded-xl bg-amber-50 px-3 py-3 text-base font-semibold text-amber-900">
                <span aria-hidden="true">⚠️ </span>
                {messages.driverTooHeavy}
              </p>
            ) : (
              <button
                type="button"
                onClick={onAccept}
                disabled={busy}
                className="min-h-16 w-full rounded-xl bg-bana-green text-xl font-bold text-white disabled:opacity-50"
              >
                {pending ?? (
                  <>
                    <span aria-hidden="true">✅ </span>
                    {messages.driverAccept}
                  </>
                )}
              </button>
            )
          )}

          {delivery.statut === "acceptee" && onStart && (
            <button
              type="button"
              onClick={onStart}
              disabled={busy}
              className="min-h-16 w-full rounded-xl bg-bana-orange text-xl font-bold text-gray-900 disabled:opacity-50"
            >
              {pending ?? (
                <>
                  <span aria-hidden="true">📦➡️ </span>
                  {messages.driverPickedUp}
                </>
              )}
            </button>
          )}

          {delivery.statut === "en_cours" && onComplete && (
            arrived ? (
              <CodeKeypad
                onSubmit={onComplete}
                busy={busy}
                initialCode={spokenCode}
                rejection={codeError}
                rejectedAt={codeErrorAt}
              />
            ) : (
              <button
                type="button"
                onClick={() => {
                  setArrived(true);
                  onArrive?.();
                }}
                className="min-h-16 w-full rounded-xl bg-bana-earth text-xl font-bold text-white"
              >
                <span aria-hidden="true">🏁 </span>
                {messages.driverArrived}
              </button>
            )
          )}
        </div>
      )}
    </article>
  );
}
