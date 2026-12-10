"use client";

interface ConfirmBarProps {
  onConfirm: () => void;
  onCancel: () => void;
  yesLabel: string;
  noLabel: string;
  disabled?: boolean;
}

/** Deux gros boutons Oui / Non, reconnaissables sans lire (couleur + pictogramme). */
export default function ConfirmBar({ onConfirm, onCancel, yesLabel, noLabel, disabled = false }: ConfirmBarProps) {
  return (
    <div className="grid grid-cols-2 gap-3">
      <button
        type="button"
        onClick={onConfirm}
        disabled={disabled}
        className="min-h-16 rounded-xl bg-bana-green text-lg font-bold text-white active:scale-[0.98] disabled:opacity-60"
      >
        <span aria-hidden="true">✅ </span>
        {yesLabel}
      </button>
      <button
        type="button"
        onClick={onCancel}
        disabled={disabled}
        className="min-h-16 rounded-xl bg-red-600 text-lg font-bold text-white active:scale-[0.98] disabled:opacity-60"
      >
        <span aria-hidden="true">❌ </span>
        {noLabel}
      </button>
    </div>
  );
}
