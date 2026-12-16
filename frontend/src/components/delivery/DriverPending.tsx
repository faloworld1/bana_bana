"use client";

import { getAppMessages } from "@/lib/i18n";
import type { DriverStatus } from "@/lib/staff";
import { useLocale } from "@/contexts/LocaleContext";
import SayButton from "@/components/voice/SayButton";
import CallTeamButton from "@/components/CallTeamButton";
import { supportTelHref } from "@/lib/support";

/**
 * Compte livreur pas encore validé (ou refusé) : une seule information à l'écran, à écouter,
 * et un bouton pour vérifier à nouveau (Realtime ne signale pas la validation).
 */
export default function DriverPending({
  status,
  onRefresh,
  refreshing,
}: {
  status: Exclude<DriverStatus, "valide">;
  onRefresh: () => void;
  refreshing: boolean;
}) {
  const { locale } = useLocale();
  const messages = getAppMessages(locale);
  const key = status === "refuse" ? "driverRefusedText" : "driverPendingText";
  return (
    <section
      role="status"
      className="rounded-2xl border border-line p-6 text-center"
    >
      <span aria-hidden="true" className="block text-6xl">
        {status === "refuse" ? "🚫" : "⏳"}
      </span>
      {status === "en_attente" && (
        <h2 className="mt-3 text-xl font-extrabold">
          {messages.driverPendingTitle}
        </h2>
      )}
      <p className="mt-2 text-lg">{messages[key]}</p>
      <div className="mt-4 flex items-center justify-center gap-3">
        <SayButton textKey={key} />
        <CallTeamButton />
        {/* Refusé et numéro de l'équipe connu : appeler sert, vérifier à nouveau non. */}
        {!(status === "refuse" && supportTelHref()) && (
          <button
            type="button"
            onClick={onRefresh}
            disabled={refreshing}
            aria-label={messages.retry}
            className="flex h-14 w-14 items-center justify-center rounded-full bg-white text-3xl shadow-sm disabled:opacity-60"
          >
            <span
              aria-hidden="true"
              className={refreshing ? "animate-spin" : ""}
            >
              🔄
            </span>
          </button>
        )}
      </div>
    </section>
  );
}
