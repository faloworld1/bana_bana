import { useEffect, useState } from "react";
import type { Locale } from "@/contexts/LocaleContext";
import type { SpokenPhrase } from "@/lib/spoken";

/** Dossier des clips wolof et leur liste (générée par `npm run audio:manifest`). */
const CLIP_DIR = "/audio/wo";
type ClipManifest = Record<string, string>;
let manifestPromise: Promise<ClipManifest> | null = null;
let playToken = 0;
let currentAudio: HTMLAudioElement | null = null;

/** Liste des clips disponibles ; vide si le fichier manque ou si le réseau échoue (repli sur le texte). */
export function loadClipManifest(): Promise<ClipManifest> {
  if (typeof window === "undefined") return Promise.resolve({});
  manifestPromise ??= fetch(`${CLIP_DIR}/manifest.json`)
    .then((res) => (res.ok ? res.json() : { clips: {} }))
    .then((data: { clips?: unknown }) =>
      data.clips && typeof data.clips === "object" ? (data.clips as ClipManifest) : {}
    )
    .catch(() => {
      manifestPromise = null; // on réessaiera au prochain appel
      return {};
    });
  return manifestPromise;
}

function playOne(url: string, token: number): Promise<void> {
  return new Promise((resolve) => {
    if (token !== playToken) return resolve();
    const audio = new Audio(url);
    currentAudio = audio;
    audio.onended = () => resolve();
    audio.onerror = () => resolve();
    audio.play().catch(() => resolve());
  });
}

async function playSequence(urls: string[]): Promise<void> {
  const token = ++playToken;
  // Préchargement : les clips s'enchaînent sans trou, même en 3G (et viennent du cache hors ligne).
  urls.forEach((url) => {
    const audio = new Audio();
    audio.preload = "auto";
    audio.src = url;
  });
  for (const url of urls) {
    if (token !== playToken) return;
    await playOne(url, token);
  }
}

/** Vrai si tous les clips de la phrase sont enregistrés. */
export async function canPlayClips(phrase: SpokenPhrase): Promise<boolean> {
  if (!phrase.clips?.length) return false;
  const manifest = await loadClipManifest();
  return phrase.clips.every((id) => id in manifest);
}

/**
 * Dit une phrase : en wolof, par clips préenregistrés si tous existent ; sinon par la synthèse
 * vocale de l'appareil, seulement si elle parle la bonne langue (voir speak).
 * Renvoie true si quelque chose est dit.
 */
export async function say(phrase: SpokenPhrase, locale: Locale): Promise<boolean> {
  if (locale === "wo" && (await canPlayClips(phrase))) {
    const manifest = await loadClipManifest();
    stopSpeaking();
    void playSequence((phrase.clips ?? []).map((id) => `${CLIP_DIR}/${manifest[id]}`));
    return true;
  }
  return speak(phrase.text, locale);
}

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

  stopSpeaking();
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = voice?.lang ?? "fr-FR";
  if (voice) utterance.voice = voice;
  synth.speak(utterance);
  return true;
}

export function stopSpeaking(): void {
  playToken += 1;
  currentAudio?.pause();
  currentAudio = null;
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

/** Vrai si l'appareil peut dire cette phrase (clips wolof complets ou voix dans la langue). */
export function useCanSay(phrase: SpokenPhrase, locale: Locale): boolean {
  const voice = useCanSpeak(locale);
  const [clips, setClips] = useState(false);
  const clipKey = phrase.clips?.join("|") ?? "";
  useEffect(() => {
    let active = true;
    if (locale !== "wo" || !clipKey) {
      setClips(false);
      return;
    }
    void canPlayClips({ text: "", clips: clipKey.split("|") }).then((ok) => {
      if (active) setClips(ok);
    });
    return () => {
      active = false;
    };
  }, [clipKey, locale]);
  return voice || clips;
}
