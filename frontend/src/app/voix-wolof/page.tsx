"use client";

/**
 * Outil interne d'enregistrement des clips wolof (phase 4 du plan IA).
 * Destiné au locuteur natif qui enregistre les voix, pas aux agriculteurs : les textes
 * d'aide sont donc en français ici, hors i18n.ts. Rien n'est envoyé sur Internet :
 * chaque enregistrement reste dans le navigateur jusqu'à ce qu'on le télécharge.
 */

import { useEffect, useMemo, useRef, useState } from "react";
import { loadClipManifest } from "@/components/voice/speak";
import { wolofClipCatalog } from "@/lib/spoken";
import { clipFileStem, type ClipManifestEntry } from "@/lib/spokenCore";

const PREFERRED_TYPES = ["audio/webm;codecs=opus", "audio/ogg;codecs=opus", "audio/mp4"];

function extensionFor(mimeType: string): string {
  if (mimeType.includes("ogg")) return "ogg";
  if (mimeType.includes("mp4")) return "m4a";
  return "webm";
}

interface Take {
  url: string;
  blob: Blob;
  extension: string;
}

export default function WolofVoicePage() {
  const catalog = useMemo(() => wolofClipCatalog(), []);
  const [existing, setExisting] = useState<Record<string, ClipManifestEntry>>({});
  const [takes, setTakes] = useState<Record<string, Take>>({});
  const [recordingId, setRecordingId] = useState<string | null>(null);
  const [onlyMissing, setOnlyMissing] = useState(true);
  const [error, setError] = useState("");
  const recorderRef = useRef<MediaRecorder | null>(null);
  const startingRef = useRef(false);
  const takesRef = useRef(takes);
  takesRef.current = takes;

  useEffect(() => {
    void loadClipManifest().then(setExisting);
  }, []);

  useEffect(
    () => () => {
      recorderRef.current?.stream.getTracks().forEach((track) => track.stop());
      Object.values(takesRef.current).forEach((take) => URL.revokeObjectURL(take.url));
    },
    []
  );

  const start = async (id: string) => {
    if (startingRef.current) return; // double appui : un seul flux micro
    startingRef.current = true;
    setError("");
    let stream: MediaStream | null = null;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: { channelCount: 1, noiseSuppression: true, echoCancellation: true },
      });
      const mimeType = PREFERRED_TYPES.find((type) => MediaRecorder.isTypeSupported(type));
      const recorder = new MediaRecorder(stream, mimeType ? { mimeType, audioBitsPerSecond: 48000 } : undefined);
      const chunks: Blob[] = [];
      recorder.ondataavailable = (event) => event.data.size && chunks.push(event.data);
      recorder.onstop = () => {
        stream?.getTracks().forEach((track) => track.stop());
        const type = recorder.mimeType || "audio/webm";
        const blob = new Blob(chunks, { type: type.split(";")[0] });
        const previous = takesRef.current[id];
        if (previous) URL.revokeObjectURL(previous.url);
        const take = { url: URL.createObjectURL(blob), blob, extension: extensionFor(type) };
        setTakes((current) => ({ ...current, [id]: take }));
        setRecordingId(null);
      };
      recorderRef.current = recorder;
      recorder.start();
      setRecordingId(id);
    } catch {
      stream?.getTracks().forEach((track) => track.stop());
      setError("Enregistrement impossible : autorisez le micro, ou essayez un autre navigateur.");
    } finally {
      startingRef.current = false;
    }
  };

  const stop = () => recorderRef.current?.stop();

  const download = (id: string) => {
    const take = takes[id];
    if (!take) return;
    const link = document.createElement("a");
    link.href = take.url;
    const entry = catalog.find((clip) => clip.id === id);
    link.download = `${clipFileStem(id, entry?.fingerprint ?? "00000000")}.${take.extension}`;
    link.click();
  };

  const downloadAll = () => {
    Object.keys(takes).forEach((id, index) => setTimeout(() => download(id), index * 400));
  };

  const current = (id: string, fingerprint: string) => existing[id]?.fingerprint === fingerprint;
  const visible = catalog.filter((clip) => !onlyMissing || !current(clip.id, clip.fingerprint));
  const done = catalog.filter((clip) => current(clip.id, clip.fingerprint)).length;

  return (
    <main className="mx-auto max-w-2xl space-y-4 px-4 py-6">
      <h1 className="text-2xl font-bold">Enregistrement des voix wolof</h1>
      <p className="text-gray-700">
        Lisez chaque texte naturellement, d’une voix claire, dans un endroit calme. Les morceaux entre guillemets
        s’enchaînent avec des nombres ou des noms de produits : gardez un ton neutre au début et à la fin.
        Si un texte vous semble mal écrit en wolof, notez-le : il faudra le corriger dans <code>i18n.ts</code>.
      </p>
      <p className="font-semibold">
        {done} / {catalog.length} clips déjà en place · {Object.keys(takes).length} enregistrés ici
      </p>
      <div className="flex flex-wrap gap-3">
        <label className="flex items-center gap-2">
          <input type="checkbox" checked={onlyMissing} onChange={(e) => setOnlyMissing(e.target.checked)} />
          Seulement les clips manquants
        </label>
        <button
          type="button"
          onClick={downloadAll}
          disabled={!Object.keys(takes).length}
          className="min-h-12 rounded-xl bg-bana-green px-4 font-bold text-white disabled:opacity-50"
        >
          Tout télécharger
        </button>
      </div>
      {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-red-700">{error}</p>}
      <ol className="space-y-3">
        {visible.map((clip) => {
          const take = takes[clip.id];
          const isRecording = recordingId === clip.id;
          return (
            <li key={clip.id} className="rounded-xl bg-white p-4 shadow-sm">
              <p className="text-xs text-gray-500">{clip.id}</p>
              <p className="mt-1 text-xl font-semibold">« {clip.text} »</p>
              {clip.context !== clip.text && <p className="mt-1 text-sm text-gray-600">Phrase entière : {clip.context}</p>}
              {current(clip.id, clip.fingerprint) && <p className="mt-1 text-sm text-bana-green">✅ Déjà en place</p>}
              {existing[clip.id] && !current(clip.id, clip.fingerprint) && (
                <p className="mt-1 text-sm text-amber-700">⚠️ Texte modifié depuis l’enregistrement : à refaire</p>
              )}
              <div className="mt-3 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => (isRecording ? stop() : void start(clip.id))}
                  disabled={recordingId !== null && !isRecording}
                  className={`min-h-12 rounded-xl px-4 font-bold text-white disabled:opacity-40 ${
                    isRecording ? "bg-red-600" : "bg-bana-orange"
                  }`}
                >
                  {isRecording ? "⏹ Arrêter" : take ? "🎙 Refaire" : "🎙 Enregistrer"}
                </button>
                {take && (
                  <>
                    <audio controls src={take.url} className="h-12" />
                    <button
                      type="button"
                      onClick={() => download(clip.id)}
                      className="min-h-12 rounded-xl bg-gray-100 px-4 font-semibold"
                    >
                      ⬇ Télécharger
                    </button>
                  </>
                )}
              </div>
            </li>
          );
        })}
      </ol>
    </main>
  );
}
