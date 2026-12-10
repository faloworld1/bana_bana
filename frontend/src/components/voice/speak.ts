import { useEffect, useState } from "react";
import type { Locale } from "@/contexts/LocaleContext";
import { expectedFingerprints, type SpokenPhrase } from "@/lib/spoken";
import { type ClipManifestEntry, isClipCurrent, playClipSequence } from "@/lib/spokenCore";

/** Dossier des clips wolof et leur liste (générée par `npm run audio:manifest`). */
const CLIP_DIR = "/audio/wo";
type ClipManifest = Record<string, ClipManifestEntry>;
let manifestPromise: Promise<ClipManifest> | null = null;
/** Jeton de lecture : chaque nouvelle phrase ou stopSpeaking() l'incrémente et annule la précédente. */
let playToken = 0;
/** Un seul lecteur réutilisé : sur iPhone, il reste autorisé à jouer après le premier appui. */
let player: HTMLAudioElement | null = null;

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

/** Joue un clip ; false s'il est introuvable, illisible ou bloqué par le navigateur. */
function playOne(url: string): Promise<boolean> {
  return new Promise((resolve) => {
    player ??= new Audio();
    const audio = player;
    const done = (ok: boolean) => {
      audio.onended = null;
      audio.onerror = null;
      audio.onpause = null;
      resolve(ok);
    };
    audio.onended = () => done(true);
    audio.onerror = () => done(false);
    // stopSpeaking() met en pause : la séquence s'arrête.
    audio.onpause = () => {
      if (!audio.ended) done(false);
    };
    audio.src = url;
    audio.play().catch(() => done(false));
  });
}

/** Vrai si tous les clips de la phrase sont enregistrés et correspondent au texte actuel. */
export async function canPlayClips(phrase: SpokenPhrase): Promise<boolean> {
  if (!phrase.clips?.length) return false;
  const manifest = await loadClipManifest();
  const expected = expectedFingerprints();
  return phrase.clips.every((id) => isClipCurrent(manifest[id], expected[id]));
}

/**
 * Dit une phrase : en wolof, par clips préenregistrés si tous existent et sont à jour ;
 * sinon par la synthèse vocale de l'appareil, seulement si elle parle la bonne langue (voir speak).
 * Une phrase plus récente, ou stopSpeaking(), annule celle-ci, même pendant le chargement.
 * Renvoie true si toute la phrase a été dite (ou la synthèse lancée).
 */
export async function say(phrase: SpokenPhrase, locale: Locale): Promise<boolean> {
  stopSpeaking();
  const token = playToken;
  const cancelled = () => token !== playToken;
  if (locale === "wo" && (await canPlayClips(phrase))) {
    const manifest = await loadClipManifest();
    if (cancelled()) return false;
    const urls = (phrase.clips ?? []).map((id) => `${CLIP_DIR}/${manifest[id].file}`);
    return playClipSequence(urls, playOne, cancelled);
  }
  if (cancelled()) return false;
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
  if (player && !player.paused) player.pause();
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
