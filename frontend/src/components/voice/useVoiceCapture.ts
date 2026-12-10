"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { Locale } from "@/contexts/LocaleContext";

/** Résultat d'une prise de parole : texte (reconnaissance du navigateur) ou audio à transcrire. */
export type VoiceCapture = { kind: "text"; text: string } | { kind: "audio"; blob: Blob };
export type VoiceCaptureError = "unsupported" | "microphone" | "recognition" | "noSpeech" | "tooShort";

/** En dessous, l'appui était sans doute accidentel : on n'envoie rien sur le réseau. */
const MIN_RECORDING_MS = 800;
/** Opus mono à 24 kb/s : environ 90 Ko pour 30 s au lieu d'environ 480 Ko par défaut. */
const AUDIO_BITS_PER_SECOND = 24000;
const PREFERRED_MIME_TYPES = ["audio/webm;codecs=opus", "audio/ogg;codecs=opus", "audio/mp4"];

function recorderOptions(): MediaRecorderOptions {
  const mimeType = PREFERRED_MIME_TYPES.find(
    (type) => typeof MediaRecorder.isTypeSupported === "function" && MediaRecorder.isTypeSupported(type)
  );
  return mimeType ? { mimeType, audioBitsPerSecond: AUDIO_BITS_PER_SECOND } : { audioBitsPerSecond: AUDIO_BITS_PER_SECOND };
}

interface RecognitionAlternative {
  transcript: string;
}
interface RecognitionEvent extends Event {
  results: ArrayLike<ArrayLike<RecognitionAlternative>>;
}
interface RecognitionErrorEvent extends Event {
  error?: string;
}
interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  onresult: ((event: RecognitionEvent) => void) | null;
  onerror: ((event: RecognitionErrorEvent) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}
type SpeechRecognitionConstructor = new () => SpeechRecognitionLike;
type SpeechRecognitionWindow = Window & {
  SpeechRecognition?: SpeechRecognitionConstructor;
  webkitSpeechRecognition?: SpeechRecognitionConstructor;
};

interface Options {
  locale: Locale;
  onCapture: (capture: VoiceCapture) => void;
  onError: (reason: VoiceCaptureError) => void;
  /** Durée maximale d'un enregistrement audio (réseau 3G). */
  maxSeconds?: number;
}

/**
 * Prise de parole partagée (agriculteur, livreur).
 * Français : reconnaissance du navigateur si elle existe, sinon enregistrement.
 * Wolof : toujours un enregistrement, transcrit par le serveur.
 */
export function useVoiceCapture({ locale, onCapture, onError, maxSeconds = 30 }: Options) {
  const [recording, setRecording] = useState(false);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const callbacks = useRef({ onCapture, onError });
  callbacks.current = { onCapture, onError };

  const clearTimer = () => {
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = null;
  };

  useEffect(() => {
    return () => {
      clearTimer();
      const recognition = recognitionRef.current;
      if (recognition) {
        recognition.onend = null;
        recognition.onerror = null;
        recognition.onresult = null;
        recognition.stop();
      }
      const recorder = recorderRef.current;
      if (recorder?.state === "recording") {
        recorder.onstop = null;
        recorder.ondataavailable = null;
        recorder.stop();
      }
      streamRef.current?.getTracks().forEach((track) => track.stop());
    };
  }, []);

  const startRecording = useCallback(async () => {
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      callbacks.current.onError("unsupported");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { channelCount: 1, noiseSuppression: true, echoCancellation: true },
      });
      streamRef.current = stream;
      let recorder: MediaRecorder;
      try {
        recorder = new MediaRecorder(stream, recorderOptions());
      } catch {
        recorder = new MediaRecorder(stream);
      }
      const startedAt = Date.now();
      recorderRef.current = recorder;
      const chunks: Blob[] = [];
      recorder.ondataavailable = (event) => chunks.push(event.data);
      recorder.onstop = () => {
        clearTimer();
        stream.getTracks().forEach((track) => track.stop());
        streamRef.current = null;
        recorderRef.current = null;
        setRecording(false);
        if (Date.now() - startedAt < MIN_RECORDING_MS) {
          callbacks.current.onError("tooShort");
          return;
        }
        const blob = new Blob(chunks, { type: recorder.mimeType.split(";")[0] || "audio/webm" });
        callbacks.current.onCapture({ kind: "audio", blob });
      };
      recorder.start();
      setRecording(true);
      timerRef.current = setTimeout(() => {
        if (recorder.state === "recording") recorder.stop();
      }, maxSeconds * 1000);
    } catch {
      setRecording(false);
      callbacks.current.onError("microphone");
    }
  }, [maxSeconds]);

  const start = useCallback(async () => {
    const win = window as SpeechRecognitionWindow;
    const Recognition = locale === "fr" ? win.SpeechRecognition ?? win.webkitSpeechRecognition : undefined;
    if (!Recognition) {
      await startRecording();
      return;
    }
    const recognition = new Recognition();
    recognition.lang = "fr-FR";
    recognition.interimResults = false;
    let heard = false;
    let fallingBack = false;
    recognition.onresult = (event) => {
      const transcript = event.results[0]?.[0]?.transcript?.trim();
      if (!transcript) return;
      heard = true;
      callbacks.current.onCapture({ kind: "text", text: transcript });
    };
    recognition.onerror = (event) => {
      const code = event.error ?? "";
      if (code === "network") {
        // La reconnaissance de Chrome Android passe par Internet : on bascule sur l'enregistrement.
        fallingBack = true;
        return;
      }
      heard = true; // l'erreur est signalée : pas de second message à la fin
      if (code === "not-allowed" || code === "service-not-allowed" || code === "audio-capture") {
        callbacks.current.onError("microphone");
      } else if (code === "no-speech") {
        callbacks.current.onError("noSpeech");
      } else if (code !== "aborted") {
        callbacks.current.onError("recognition");
      }
    };
    recognition.onend = () => {
      recognitionRef.current = null;
      setRecording(false);
      if (fallingBack) {
        void startRecording();
      } else if (!heard) {
        callbacks.current.onError("noSpeech");
      }
    };
    recognitionRef.current = recognition;
    setRecording(true);
    try {
      recognition.start();
    } catch {
      recognitionRef.current = null;
      setRecording(false);
      await startRecording();
    }
  }, [locale, startRecording]);

  const stop = useCallback(() => {
    if (recognitionRef.current) {
      recognitionRef.current.stop();
    } else if (recorderRef.current?.state === "recording") {
      recorderRef.current.stop();
    }
  }, []);

  return { recording, start, stop };
}
