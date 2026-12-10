import { useEffect, useState } from "react";
import type { Locale } from "@/contexts/LocaleContext";

/**
 * Lit un texte à voix haute dans la langue choisie.
 * En wolof, on ne parle que si l'appareil a une vraie voix wolof : jamais une voix
 * française qui lirait du wolof. Sinon, le texte reste affiché en gros (et, plus tard,
 * des clips préenregistrés prendront le relais : phase 4 du plan IA).
 * Renvoie true si la lecture a été lancée.
 */
export function speak(text: string, locale: Locale): boolean {
  if (typeof window === "undefined" || !("speechSynthesis" in window) || !text) return false;
  const synth = window.speechSynthesis;
  const wanted = locale === "wo" ? "wo" : "fr";
  const voice = synth.getVoices().find((candidate) => candidate.lang.toLowerCase().startsWith(wanted));
  if (locale === "wo" && !voice) return false;

  synth.cancel();
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = voice?.lang ?? "fr-FR";
  if (voice) utterance.voice = voice;
  synth.speak(utterance);
  return true;
}

export function stopSpeaking(): void {
  if (typeof window !== "undefined" && "speechSynthesis" in window) window.speechSynthesis.cancel();
}

function hasVoiceFor(locale: Locale): boolean {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return false;
  const wanted = locale === "wo" ? "wo" : "fr";
  const voices = window.speechSynthesis.getVoices();
  // En français, la voix par défaut du navigateur suffit même si la liste n'est pas encore chargée.
  if (locale === "fr") return true;
  return voices.some((voice) => voice.lang.toLowerCase().startsWith(wanted));
}

/**
 * Vrai si l'appareil peut lire à voix haute dans cette langue.
 * Sur Android, la liste des voix arrive souvent après le premier rendu : on écoute « voiceschanged ».
 */
export function useCanSpeak(locale: Locale): boolean {
  const [available, setAvailable] = useState(false);
  useEffect(() => {
    const update = () => setAvailable(hasVoiceFor(locale));
    update();
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
    window.speechSynthesis.addEventListener("voiceschanged", update);
    return () => window.speechSynthesis.removeEventListener("voiceschanged", update);
  }, [locale]);
  return available;
}
