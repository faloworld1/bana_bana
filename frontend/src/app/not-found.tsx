"use client";

import Link from "next/link";
import Header from "@/components/Header";
import Icon from "@/components/ui/Icon";
import { useLocale } from "@/contexts/LocaleContext";
import { getAppMessages } from "@/lib/i18n";

/** Page introuvable (réponse HTTP 404) : un pictogramme, une phrase, un seul bouton vers l'accueil. */
export default function NotFound() {
  const { locale } = useLocale();
  const messages = getAppMessages(locale);
  return (
    <div className="flex min-h-screen flex-col bg-white">
      <Header />
      <main className="mx-auto flex w-full max-w-md flex-1 flex-col items-center px-4 py-16 text-center">
        <span className="flex h-20 w-20 items-center justify-center rounded-2xl bg-surface text-bana-green">
          <Icon name="leaf" size={40} />
        </span>
        <p className="mt-6 text-sm font-semibold text-muted">404</p>
        <h1 className="mt-1 text-[1.6rem] font-extrabold leading-tight tracking-tight">{messages.notFoundTitle}</h1>
        <p className="mt-2 text-muted">{messages.notFoundText}</p>
        <Link
          href="/"
          className="mt-8 inline-flex min-h-12 items-center gap-2 rounded-full bg-bana-green px-6 font-semibold text-white"
        >
          <Icon name="home" size={20} />
          {messages.notFoundCta}
        </Link>
      </main>
    </div>
  );
}
