"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { getAppMessages } from "@/lib/i18n";
import { missionPhrase, telHref } from "@/lib/driverMissions";
import type { Delivery } from "@/lib/types";
import { useLocale } from "@/contexts/LocaleContext";
import { say, useCanSay } from "@/components/voice/speak";

/** Bouton 🔊 : entendre la mission avant de l'accepter (clips wolof s'ils existent, voix française sinon). */
export function ListenButton({ delivery }: { delivery: Delivery }) {
  const { locale } = useLocale();
  const messages = getAppMessages(locale);
  const phrase = missionPhrase(delivery, locale);
  // En wolof, le bouton n'apparaît que si tous les clips de la phrase sont enregistrés.
  if (!useCanSay(phrase, locale)) return null;
  return (
    <button
      type="button"
      onClick={() => void say(phrase, locale)}
      aria-label={messages.driverListen}
      className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-bana-green/10 text-3xl"
    >
      <span aria-hidden="true">🔊</span>
    </button>
  );
}

interface Contacts {
  agriculteur_telephone: string | null;
  acheteur_telephone: string | null;
}

/** Gros boutons d'appel, pour le seul livreur de la mission (la base ne donne les numéros qu'à lui). */
export function CallButtons({ deliveryId }: { deliveryId: string }) {
  const { locale } = useLocale();
  const messages = getAppMessages(locale);
  const [contacts, setContacts] = useState<Contacts | null>(null);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    let active = true;
    void createClient()
      .rpc("mission_contacts", { p_delivery_id: deliveryId })
      .then(({ data, error }) => {
        if (!active || error) return; // réseau ou base pas à jour : pas de faux « pas de numéro »
        const rows = (data as Contacts[] | null) ?? [];
        setContacts(rows[0] ?? null);
        setLoaded(true);
      });
    return () => {
      active = false;
    };
  }, [deliveryId]);

  if (!loaded) return null;
  const farmer = telHref(contacts?.agriculteur_telephone);
  const buyer = telHref(contacts?.acheteur_telephone);
  if (!farmer && !buyer) {
    return (
      <p className="rounded-xl bg-gray-100 px-3 py-2 text-base text-gray-800">
        <span aria-hidden="true">📵 </span>
        {messages.driverNoPhone}
      </p>
    );
  }
  const link = "flex min-h-14 items-center justify-center rounded-xl bg-white text-lg font-bold border-2 border-bana-green text-bana-green";
  return (
    <div className="grid grid-cols-2 gap-2">
      {farmer && (
        <a href={farmer} className={link}>
          <span aria-hidden="true">📞🧑‍🌾 </span>
          {messages.driverCallFarmer}
        </a>
      )}
      {buyer && (
        <a href={buyer} className={link}>
          <span aria-hidden="true">📞🏠 </span>
          {messages.driverCallBuyer}
        </a>
      )}
    </div>
  );
}
