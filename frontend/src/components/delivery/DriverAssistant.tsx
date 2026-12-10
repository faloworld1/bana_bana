"use client";

import { useEffect, useState } from "react";
import {
  askDriverAssistantText,
  askDriverAssistantVoice,
  type DriverAssistantReply,
  getSpeechCapabilities,
  type SpeechCapabilities,
} from "@/lib/api";
import { aiErrorText, voiceCaptureText } from "@/lib/aiErrors";
import { getAppMessages } from "@/lib/i18n";
import { type SpokenKey, spokenMessage } from "@/lib/spoken";
import type { Delivery } from "@/lib/types";
import { useLocale } from "@/contexts/LocaleContext";
import ConfirmBar from "@/components/voice/ConfirmBar";
import VoiceButton from "@/components/voice/VoiceButton";
import { say, stopSpeaking } from "@/components/voice/speak";
import { type VoiceCapture, useVoiceCapture } from "@/components/voice/useVoiceCapture";

const INTENT_ICONS: Record<DriverAssistantReply["intention"], string> = {
  accepter_livraison: "✅",
  colis_recupere: "📦➡️",
  je_suis_arrive: "🏁",
  saisir_code: "🔢",
  voir_missions: "🛵",
  aide: "❓",
  inconnu: "🤔",
};

/** Ce que l'assistant propose : une phrase, et éventuellement une action à confirmer. */
interface Proposal {
  key: SpokenKey;
  confirm?: () => void;
  mission?: Delivery;
}

interface Props {
  deliveries: Delivery[];
  driverId: string | undefined;
  capacityKg: number | null;
  onAccept: (id: string) => void;
  onStart: (id: string) => void;
  /** Ouvre le clavier du code de la mission, prérempli si le code a été dicté. */
  onArrived: (id: string, code?: string) => void;
}

export function missionElementId(id: string) {
  return `mission-${id}`;
}

function scrollToMission(id?: string) {
  const target = id ? document.getElementById(missionElementId(id)) : document.querySelector("main");
  target?.scrollIntoView({ behavior: "smooth", block: "start" });
}

/**
 * Assistant vocal du livreur. Il ne fait rien seul : accepter une mission ou partir avec le colis
 * se confirme par « Oui », et un code dicté s'affiche dans le clavier, envoyé seulement par « Valider ».
 */
export default function DriverAssistant({ deliveries, driverId, capacityKg, onAccept, onStart, onArrived }: Props) {
  const { locale } = useLocale();
  const messages = getAppMessages(locale);
  const [thinking, setThinking] = useState(false);
  const [reply, setReply] = useState<DriverAssistantReply | null>(null);
  const [proposal, setProposal] = useState<Proposal | null>(null);
  const [error, setError] = useState("");
  const [caps, setCaps] = useState<SpeechCapabilities | null>(null);

  useEffect(() => {
    let active = true;
    getSpeechCapabilities()
      .then((value) => active && setCaps(value))
      .catch(() => undefined);
    return () => {
      active = false;
      stopSpeaking();
    };
  }, []);

  const mine = (status: Delivery["statut"]) =>
    deliveries.filter((d) => d.livreur_id === driverId && d.statut === status);

  /** Une seule mission possible : on la propose ; sinon on montre la liste (on ne choisit pas à la place du livreur). */
  const propose = (answer: DriverAssistantReply): Proposal => {
    switch (answer.intention) {
      case "accepter_livraison": {
        const fitting = deliveries.filter(
          (d) => d.statut === "disponible" && (capacityKg == null || Number(d.order?.quantite ?? 0) <= capacityKg)
        );
        if (fitting.length !== 1) return { key: "driverChooseMission" };
        const mission = fitting[0];
        return { key: "driverAskAccept", mission, confirm: () => onAccept(mission.id) };
      }
      case "colis_recupere": {
        const accepted = mine("acceptee");
        if (accepted.length !== 1) return { key: accepted.length ? "driverChooseMission" : "driverNoCurrent" };
        const mission = accepted[0];
        return { key: "driverAskPickedUp", mission, confirm: () => onStart(mission.id) };
      }
      case "je_suis_arrive":
      case "saisir_code": {
        const onRoad = mine("en_cours");
        if (onRoad.length !== 1) return { key: onRoad.length ? "driverChooseMission" : "driverNoCurrent" };
        const code = answer.code ?? undefined;
        onArrived(onRoad[0].id, code);
        return { key: code ? "driverCodeHeard" : "driverAskCode", mission: onRoad[0] };
      }
      case "voir_missions":
        return { key: "driverChooseMission" };
      case "aide":
        return { key: "driverHelp" };
      default:
        return { key: "assistantNotUnderstood" };
    }
  };

  const handleReply = (answer: DriverAssistantReply) => {
    const next = propose(answer);
    setReply(answer);
    setProposal(next);
    void say(spokenMessage(locale, next.key), locale);
    if (!next.confirm) scrollToMission(next.mission?.id);
  };

  const handleCapture = async (capture: VoiceCapture) => {
    setThinking(true);
    setError("");
    try {
      const answer =
        capture.kind === "text"
          ? await askDriverAssistantText(capture.text, locale)
          : await askDriverAssistantVoice(capture.blob, locale);
      handleReply(answer);
    } catch (err) {
      setError(aiErrorText(err, messages, { locale, fallback: messages.assistantNotUnderstood, voice: true }));
    } finally {
      setThinking(false);
    }
  };

  const { recording, start, stop } = useVoiceCapture({
    locale,
    onCapture: (capture) => void handleCapture(capture),
    onError: (reason) => setError(voiceCaptureText(reason, messages)),
  });

  const clear = () => {
    stopSpeaking();
    setReply(null);
    setProposal(null);
  };

  const begin = () => {
    clear();
    setError("");
    void start();
  };

  // En wolof, pas de micro tant que le serveur ne sait pas transcrire le wolof : les boutons suffisent.
  if (locale === "wo" && caps?.wo !== true) return null;

  const status = recording
    ? messages.assistantListening
    : thinking
      ? messages.assistantThinking
      : messages.driverAssistantHint;

  return (
    <section aria-label={messages.assistantTitle} className="rounded-2xl bg-white p-4 shadow-sm">
      <div className="flex items-center gap-4">
        <VoiceButton
          size="lg"
          recording={recording}
          busy={thinking}
          onStart={begin}
          onStop={stop}
          labelIdle={messages.assistantTitle}
          labelRecording={messages.stopListening}
        />
        <p role="status" className="min-w-0 text-base text-gray-800">
          {status}
        </p>
      </div>

      {error && (
        <p role="alert" className="mt-3 rounded-xl bg-red-50 px-4 py-3 text-base text-red-700">
          <span aria-hidden="true">⛔ </span>
          {error}
        </p>
      )}

      {reply && proposal && (
        <div className="mt-4 space-y-3">
          {reply.demo && (
            <p className="rounded-xl bg-amber-50 px-4 py-2 text-base font-semibold text-amber-900">
              <span aria-hidden="true">⚠️ </span>
              {messages.assistantDemoNotice}
            </p>
          )}
          <p className="text-base text-gray-700">
            {messages.assistantYouSaid} « {reply.texte_compris} »
          </p>
          <p className="flex items-start gap-3 text-xl font-bold">
            <span aria-hidden="true" className="text-4xl">
              {INTENT_ICONS[reply.intention]}
            </span>
            <span>{messages[proposal.key]}</span>
          </p>
          {proposal.mission && (
            <p className="rounded-xl bg-gray-50 px-4 py-2 text-lg font-semibold">
              <span aria-hidden="true">📦 </span>
              {proposal.mission.order?.product?.nom ?? ""} · {Number(proposal.mission.order?.quantite ?? 0)} kg
              <br />
              <span aria-hidden="true">🏠 </span>
              {proposal.mission.adresse_arrivee ?? "—"}
            </p>
          )}
          {proposal.confirm && (
            <ConfirmBar
              onConfirm={() => {
                proposal.confirm?.();
                clear();
              }}
              onCancel={clear}
              yesLabel={messages.yes}
              noLabel={messages.no}
            />
          )}
        </div>
      )}
    </section>
  );
}
