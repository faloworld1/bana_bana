"use client";

import { getAppMessages } from "@/lib/i18n";
import { type SpokenKey, spokenMessage } from "@/lib/spoken";
import { useLocale } from "@/contexts/LocaleContext";
import { say, useCanSay } from "@/components/voice/speak";

/** Bouton 🔊 qui dit un texte de i18n.ts. En wolof, absent tant que ses clips ne sont pas enregistrés. */
export default function SayButton({ textKey, className = "" }: { textKey: SpokenKey; className?: string }) {
  const { locale } = useLocale();
  const messages = getAppMessages(locale);
  const phrase = spokenMessage(locale, textKey);
  if (!useCanSay(phrase, locale)) return null;
  return (
    <button
      type="button"
      onClick={() => void say(phrase, locale)}
      aria-label={messages.listen}
      className={`flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-bana-green/10 text-3xl ${className}`}
    >
      <span aria-hidden="true">🔊</span>
    </button>
  );
}
