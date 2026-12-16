"use client";

import { getAppMessages } from "@/lib/i18n";
import { supportTelHref } from "@/lib/support";
import { useLocale } from "@/contexts/LocaleContext";

/** Gros bouton 📞 vers l'équipe, pour qui ne trouverait pas le numéro par écrit. */
export default function CallTeamButton({ className = "" }: { className?: string }) {
  const { locale } = useLocale();
  const href = supportTelHref();
  if (!href) return null;
  return (
    <a
      href={href}
      aria-label={getAppMessages(locale).callTeam}
      className={`flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-bana-green text-3xl text-white ${className}`}
    >
      <span aria-hidden="true">📞</span>
    </a>
  );
}
