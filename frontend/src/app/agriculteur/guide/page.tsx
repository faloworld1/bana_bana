"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import RequireAuth from "@/components/RequireAuth";
import RoleNav, { RoleHeader } from "@/components/RoleNav";
import { useLocale } from "@/contexts/LocaleContext";
import { getAppMessages } from "@/lib/i18n";
import { say, stopSpeaking, useCanSay } from "@/components/voice/speak";
import { spokenGuideStep } from "@/lib/spoken";

export default function FarmerGuidePage() {
  const { locale } = useLocale();
  const router = useRouter();
  const messages = getAppMessages(locale);
  const [stepIndex, setStepIndex] = useState(0);
  const step = messages.guideSteps[stepIndex];

  useEffect(() => stopSpeaking, []);

  const stepPhrase = spokenGuideStep(locale, stepIndex);
  const speechAvailable = useCanSay(stepPhrase, locale);

  const speakStep = () => {
    void say(stepPhrase, locale);
  };

  return (
    <RequireAuth role="agriculteur">
      <div className="min-h-screen bg-bana-cream pb-24">
        <RoleHeader title={messages.guideTitle} wolof="Njàngale" />
        <main className="mx-auto max-w-lg space-y-5 px-4 py-5">
          <p className="text-gray-700">{messages.guideIntro}</p>
          <section aria-live="polite" aria-atomic="true" className="rounded-2xl bg-white p-5 shadow-sm">
            <p className="text-sm font-semibold text-bana-green">
              {stepIndex + 1} / {messages.guideSteps.length}
            </p>
            <div
              role="progressbar"
              aria-label={messages.guideTitle}
              aria-valuemin={1}
              aria-valuemax={messages.guideSteps.length}
              aria-valuenow={stepIndex + 1}
              className="mt-2 h-2 overflow-hidden rounded-full bg-gray-200"
            >
              <div
                className="h-full bg-bana-green transition-all"
                style={{ width: `${((stepIndex + 1) / messages.guideSteps.length) * 100}%` }}
              />
            </div>
            <h2 className="mt-5 text-2xl font-bold text-bana-green-dark">{step.title}</h2>
            <p className="mt-3 text-lg leading-relaxed text-gray-700">{step.description}</p>
            {speechAvailable && (
              <button
                type="button"
                onClick={speakStep}
                className="mt-5 min-h-16 w-full rounded-xl bg-bana-orange px-4 font-bold text-white"
              >
                🔊 {messages.speakStep}
              </button>
            )}
          </section>
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => setStepIndex((current) => Math.max(0, current - 1))}
              disabled={stepIndex === 0}
              className="min-h-16 rounded-xl border border-bana-green bg-white px-3 font-semibold text-bana-green disabled:opacity-40"
            >
              ← {messages.previous}
            </button>
            {stepIndex < messages.guideSteps.length - 1 ? (
              <button
                type="button"
                onClick={() => setStepIndex((current) => Math.min(messages.guideSteps.length - 1, current + 1))}
                className="min-h-16 rounded-xl bg-bana-green px-3 font-semibold text-white"
              >
                {messages.next} →
              </button>
            ) : (
              <button
                type="button"
                onClick={() => router.push("/agriculteur")}
                className="min-h-16 rounded-xl bg-bana-green px-3 font-semibold text-white"
              >
                {messages.finish}
              </button>
            )}
          </div>
        </main>
        <RoleNav />
      </div>
    </RequireAuth>
  );
}
