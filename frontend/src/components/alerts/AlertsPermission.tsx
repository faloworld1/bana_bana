"use client";

import { useEffect, useState } from "react";
import { getAppMessages } from "@/lib/i18n";
import { useLocale } from "@/contexts/LocaleContext";
import {
  buzz,
  chime,
  installAlertSoundUnlock,
  notificationsSupported,
} from "@/components/alerts/signal";
import SayButton from "@/components/voice/SayButton";

/**
 * Bouton 🔔 pour autoriser les notifications du téléphone. Affiché seulement tant que la personne
 * n'a ni accepté ni refusé ; le son et la vibration marchent sans cette autorisation.
 */
export default function AlertsPermission({
  large = false,
}: {
  large?: boolean;
}) {
  const { locale } = useLocale();
  const messages = getAppMessages(locale);
  const [permission, setPermission] = useState<
    NotificationPermission | "unsupported"
  >("unsupported");

  useEffect(() => {
    installAlertSoundUnlock();
    if (notificationsSupported()) setPermission(Notification.permission);
  }, []);

  if (permission !== "default") return null;
  const ask = async () => {
    try {
      const answer = await Notification.requestPermission();
      setPermission(answer);
      // Accepté : on fait entendre et sentir l'alerte, pour apprendre à la reconnaître.
      if (answer === "granted") {
        chime("order");
        buzz("order");
      }
    } catch {
      setPermission("denied");
    }
  };
  return (
    <div className="mb-3 flex items-center gap-2 rounded-2xl border border-line bg-white p-3">
      <div className="flex-1">
        <button
          type="button"
          onClick={() => void ask()}
          className={`flex w-full items-center justify-center gap-2 rounded-xl bg-bana-green/10 font-bold text-bana-green-dark ${
            large ? "min-h-16 text-lg" : "min-h-12"
          }`}
        >
          <span aria-hidden="true" className="text-2xl">
            📳
          </span>
          {messages.alertsEnable}
        </button>
        <p className="mt-2 text-center text-base text-ink">
          {messages.alertsEnableHelp}
        </p>
      </div>
      {large && <SayButton textKey="alertsEnableHelp" />}
    </div>
  );
}
