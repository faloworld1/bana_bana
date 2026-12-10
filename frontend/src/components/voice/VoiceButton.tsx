"use client";

interface VoiceButtonProps {
  recording: boolean;
  busy?: boolean;
  onStart: () => void;
  onStop: () => void;
  labelIdle: string;
  labelRecording: string;
  size?: "md" | "lg";
}

/** Gros bouton micro : un appui pour parler, un appui pour terminer. */
export default function VoiceButton({
  recording,
  busy = false,
  onStart,
  onStop,
  labelIdle,
  labelRecording,
  size = "md",
}: VoiceButtonProps) {
  const dimensions = size === "lg" ? "h-24 w-24 text-5xl" : "min-h-16 min-w-16 px-4 text-3xl";
  return (
    <button
      type="button"
      onClick={recording ? onStop : onStart}
      disabled={busy}
      aria-pressed={recording}
      aria-label={recording ? labelRecording : labelIdle}
      className={`${dimensions} flex shrink-0 items-center justify-center rounded-full font-bold text-white shadow-md transition active:scale-95 disabled:opacity-60 ${
        recording ? "animate-pulse bg-red-600" : "bg-bana-orange"
      }`}
    >
      <span aria-hidden="true">{busy ? "⏳" : recording ? "⏹️" : "🎤"}</span>
    </button>
  );
}
