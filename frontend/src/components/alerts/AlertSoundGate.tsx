"use client";

import { useEffect, useState } from "react";
import { getAppMessages } from "@/lib/i18n";
import { useLocale } from "@/contexts/LocaleContext";
import {
  buzz,
  chime,
  installAlertSoundUnlock,
  isAlertSoundReady,
  onAlertSoundChange,
  resumeAlertSound,
} from "@/components/alerts/signal";

/**
 * Tant que le navigateur bloque le son (aucun toucher depuis l'ouverture), un gros bouton 🔇 le dit.
 * Le toucher débloque le son et fait entendre l'alerte, pour apprendre à la reconnaître.
 */
export default function AlertSoundGate() {
  const { locale } = useLocale();
  const [ready, setReady] = useState<boolean | null>(true);

  useEffect(() => {
    installAlertSoundUnlock();
    setReady(isAlertSoundReady());
    return onAlertSoundChange((value) => setReady(value));
  }, []);

  if (ready !== false) return null;
  const unlock = async () => {
    if (await resumeAlertSound()) {
      chime("info");
      buzz("info");
    }
  };
  return (
    <button
      type="button"
      onClick={() => void unlock()}
      className="mb-3 flex min-h-16 w-full items-center justify-center gap-3 rounded-2xl border-2 border-bana-gold bg-white px-4 text-lg font-bold"
    >
      <span aria-hidden="true" className="text-3xl">🔇</span>
      {getAppMessages(locale).alertsSoundOff}
    </button>
  );
}
