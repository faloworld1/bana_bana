"use client";

import { useEffect, useState } from "react";
import { getSpeechCapabilities, type SpeechCapabilities, transcribeAudio } from "@/lib/api";
import { aiErrorText, voiceCaptureText } from "@/lib/aiErrors";
import { getAppMessages } from "@/lib/i18n";
import { codeDigitsFromSpeech } from "@/lib/spokenCore";
import { useLocale } from "@/contexts/LocaleContext";
import VoiceButton from "@/components/voice/VoiceButton";
import { type VoiceCapture, useVoiceCapture } from "@/components/voice/useVoiceCapture";

const CODE_LENGTH = 4;
const KEYS = ["1", "2", "3", "4", "5", "6", "7", "8", "9"];

interface Props {
  onSubmit: (code: string) => void;
  busy?: boolean;
  /** Code reçu d'ailleurs (assistant vocal), à vérifier avant d'envoyer. */
  initialCode?: string;
  /** Refus de la base (code faux ou bloqué), montré ici plutôt qu'en haut de page. */
  rejection?: string;
  rejectedAt?: number;
}

/** Code du client sans clavier du téléphone : gros chiffres, ou code dicté, puis validation. */
export default function CodeKeypad({ onSubmit, busy = false, initialCode = "", rejection, rejectedAt }: Props) {
  const { locale } = useLocale();
  const messages = getAppMessages(locale);
  const [code, setCode] = useState(initialCode.slice(0, CODE_LENGTH));
  const [error, setError] = useState("");
  const [caps, setCaps] = useState<SpeechCapabilities | null>(null);
  const [listening, setListening] = useState(false);

  useEffect(() => {
    if (initialCode) setCode(initialCode.slice(0, CODE_LENGTH));
  }, [initialCode]);

  // Code refusé : on vide la saisie pour retaper sans effacer chiffre par chiffre.
  useEffect(() => {
    if (rejectedAt) setCode("");
  }, [rejectedAt]);

  useEffect(() => {
    let active = true;
    getSpeechCapabilities()
      .then((value) => active && setCaps(value))
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  const applySpeech = (text: string) => {
    const digits = codeDigitsFromSpeech(text, CODE_LENGTH);
    if (digits) {
      setCode(digits);
      setError("");
    } else {
      setError(messages.voiceNotHeard);
    }
  };

  const handleCapture = async (capture: VoiceCapture) => {
    if (capture.kind === "text") {
      applySpeech(capture.text);
      return;
    }
    setListening(true);
    try {
      const result = await transcribeAudio(capture.blob, locale);
      applySpeech(result.texte);
    } catch (err) {
      setError(aiErrorText(err, messages, { locale, fallback: messages.voiceUnavailable, voice: true }));
    } finally {
      setListening(false);
    }
  };

  const voice = useVoiceCapture({
    locale,
    onCapture: (capture) => void handleCapture(capture),
    onError: (reason) => setError(voiceCaptureText(reason, messages)),
    maxSeconds: 10,
  });
  // En wolof, pas de micro tant que le serveur ne sait pas transcrire le wolof.
  const voiceAvailable = locale !== "wo" || caps?.wo === true;

  const press = (digit: string) => {
    setError("");
    setCode((current) => (current.length < CODE_LENGTH ? current + digit : current));
  };

  return (
    <div className="space-y-3">
      <p className="text-lg font-bold">{messages.driverCodeTitle}</p>
      <div className="flex justify-center gap-3" aria-live="polite">
        {Array.from({ length: CODE_LENGTH }, (_, index) => (
          <span
            key={index}
            className="flex h-16 w-14 items-center justify-center rounded-xl border-2 border-bana-green bg-white text-3xl font-bold"
          >
            {code[index] ?? ""}
          </span>
        ))}
      </div>
      {(error || (rejection && !code)) && (
        <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-base font-semibold text-red-700">
          <span aria-hidden="true">⛔ </span>
          {error || rejection}
        </p>
      )}
      <div className="grid grid-cols-3 gap-2">
        {KEYS.map((digit) => (
          <button
            key={digit}
            type="button"
            onClick={() => press(digit)}
            className="min-h-16 rounded-xl bg-gray-100 text-3xl font-bold active:bg-gray-200"
          >
            {digit}
          </button>
        ))}
        <button
          type="button"
          onClick={() => setCode((current) => current.slice(0, -1))}
          aria-label={messages.driverCodeDelete}
          className="min-h-16 rounded-xl bg-red-100 text-3xl font-bold text-red-700"
        >
          ⬅
        </button>
        <button
          type="button"
          onClick={() => press("0")}
          className="min-h-16 rounded-xl bg-gray-100 text-3xl font-bold active:bg-gray-200"
        >
          0
        </button>
        {voiceAvailable ? (
          <VoiceButton
            recording={voice.recording}
            busy={listening}
            onStart={() => void voice.start()}
            onStop={voice.stop}
            labelIdle={messages.driverCodeTitle}
            labelRecording={messages.stopListening}
          />
        ) : (
          <span />
        )}
      </div>
      <button
        type="button"
        disabled={busy || code.length !== CODE_LENGTH}
        onClick={() => onSubmit(code)}
        className="min-h-16 w-full rounded-xl bg-bana-green text-xl font-bold text-white disabled:opacity-50"
      >
        <span aria-hidden="true">{busy ? "⏳ " : "✅ "}</span>
        {busy ? messages.driverSending : messages.driverCodeValidate}
      </button>
    </div>
  );
}
