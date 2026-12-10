"use client";

interface NumberStepperProps {
  value: string;
  onChange: (value: string) => void;
  steps: number[];
  min?: number;
  decreaseLabel: string;
  increaseLabel: string;
  unit: string;
}

/** Boutons − / + à grands pas, pour ne pas obliger à taper au clavier (prix, quantité). */
export default function NumberStepper({
  value,
  onChange,
  steps,
  min = 0,
  decreaseLabel,
  increaseLabel,
  unit,
}: NumberStepperProps) {
  const current = Number(value) || 0;
  const apply = (delta: number) => {
    const next = Math.max(min, Math.round((current + delta) * 100) / 100);
    onChange(next > 0 ? String(next) : "");
  };

  return (
    <div className="mt-2 grid grid-cols-2 gap-2">
      <div className="flex flex-col gap-2">
        {steps.map((step) => (
          <button
            key={`minus-${step}`}
            type="button"
            onClick={() => apply(-step)}
            disabled={current - step < min}
            aria-label={`${decreaseLabel} ${step} ${unit}`}
            className="min-h-14 rounded-xl bg-gray-100 text-lg font-bold disabled:opacity-40"
          >
            − {step}
          </button>
        ))}
      </div>
      <div className="flex flex-col gap-2">
        {steps.map((step) => (
          <button
            key={`plus-${step}`}
            type="button"
            onClick={() => apply(step)}
            aria-label={`${increaseLabel} ${step} ${unit}`}
            className="min-h-14 rounded-xl bg-bana-green text-lg font-bold text-white"
          >
            + {step}
          </button>
        ))}
      </div>
    </div>
  );
}
