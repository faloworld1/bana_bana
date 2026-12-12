"use client";

import { useLocale } from "@/contexts/LocaleContext";
import { APP_MESSAGES } from "@/lib/i18n";

/** Choix de la langue : deux segments, le drapeau aide qui ne lit pas. */
export default function LanguageSwitcher() {
  const { locale, setLocale } = useLocale();
  const option = (value: "fr" | "wo", flag: string, label: string) => (
    <button
      type="button"
      onClick={() => setLocale(value)}
      aria-pressed={locale === value}
      className={`flex min-h-12 items-center gap-1.5 rounded-full px-3.5 text-sm font-semibold transition-colors ${
        locale === value ? "bg-ink text-white" : "text-ink hover:bg-surface"
      }`}
    >
      <span aria-hidden="true">{flag}</span>
      {label}
    </button>
  );

  return (
    <div role="group" aria-label={APP_MESSAGES[locale].language} className="flex rounded-full border border-line bg-white p-0.5">
      {option("fr", "🇫🇷", "Français")}
      {option("wo", "🇸🇳", "Wolof")}
    </div>
  );
}
