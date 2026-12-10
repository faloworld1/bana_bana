"use client";

import { useLocale } from "@/contexts/LocaleContext";
import { APP_MESSAGES } from "@/lib/i18n";

export default function LanguageSwitcher() {
  const { locale, setLocale } = useLocale();

  return (
    <div role="group" aria-label={APP_MESSAGES[locale].language} className="flex gap-2">
      <button
        type="button"
        onClick={() => setLocale("fr")}
        aria-pressed={locale === "fr"}
        className={`min-h-12 rounded-xl border px-4 font-semibold ${
          locale === "fr" ? "border-bana-green bg-bana-green text-white" : "border-gray-300 bg-white text-gray-800"
        }`}
      >
        🇫🇷 Français
      </button>
      <button
        type="button"
        onClick={() => setLocale("wo")}
        aria-pressed={locale === "wo"}
        className={`min-h-12 rounded-xl border px-4 font-semibold ${
          locale === "wo" ? "border-bana-green bg-bana-green text-white" : "border-gray-300 bg-white text-gray-800"
        }`}
      >
        🇸🇳 Wolof
      </button>
    </div>
  );
}
