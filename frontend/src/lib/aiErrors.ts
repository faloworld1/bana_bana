import type { Locale } from "@/contexts/LocaleContext";
import { ApiError, NETWORK_OFFLINE, NETWORK_TIMEOUT } from "@/lib/api";
import type { AppMessages } from "@/lib/i18n";

interface Options {
  locale: Locale;
  fallback: string;
  /** Erreur survenue sur un envoi de voix (pour annoncer « wolof bientôt » sur un 503). */
  voice?: boolean;
}

/** Traduit une erreur d'API en message simple, dans la langue de l'utilisateur. */
export function aiErrorText(err: unknown, messages: AppMessages, { locale, fallback, voice = false }: Options): string {
  if (!(err instanceof ApiError)) return fallback;
  switch (err.status) {
    case NETWORK_OFFLINE:
      return messages.networkOffline;
    case NETWORK_TIMEOUT:
      return messages.networkSlow;
    case 401:
      return messages.aiSessionExpired;
    case 429:
      return messages.aiRateLimited;
    case 400:
    case 413:
    case 422:
      return voice ? messages.voiceNotHeard : fallback;
    case 503:
      return voice && locale === "wo" ? messages.voiceWolofSoon : messages.aiUnavailable;
    case 502:
      return messages.aiUnavailable;
    default:
      return fallback;
  }
}

/** Message pour un échec de prise de parole (avant tout envoi réseau). */
export function voiceCaptureText(
  reason: "unsupported" | "microphone" | "recognition" | "noSpeech" | "tooShort",
  messages: AppMessages
): string {
  if (reason === "microphone") return messages.microphoneUnavailable;
  if (reason === "noSpeech" || reason === "tooShort") return messages.voiceNotHeard;
  return messages.voiceUnavailable;
}
