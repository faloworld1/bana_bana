"use client";

import { useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import Header from "@/components/Header";
import LanguageSwitcher from "@/components/LanguageSwitcher";
import { useLocale } from "@/contexts/LocaleContext";
import { getAppMessages } from "@/lib/i18n";
import RoleCard from "@/components/RoleCard";
import { useAuth } from "@/contexts/AuthContext";
import {
  APP_NAME,
  ROLES,
} from "@/lib/constants";

export default function HomePage() {
  const { user, profile, loading } = useAuth();
  const { locale } = useLocale();
  const messages = getAppMessages(locale);
  const router = useRouter();

  useEffect(() => {
    if (!loading && user && profile) {
      router.replace(`/${profile.role}`);
    }
  }, [user, profile, loading, router]);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="animate-pulse text-bana-green">Chargement...</div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col">
      <Header />

      <main className="flex-1 max-w-4xl mx-auto w-full px-4 py-8">
        <div className="mb-6 flex justify-center">
          <LanguageSwitcher />
        </div>
        <section className="text-center mb-10">
          <div className="inline-block bg-bana-gold/30 text-bana-green-dark px-4 py-1.5 rounded-full text-sm font-medium mb-4">
            {messages.homeBadge}
          </div>
          <h1 className="text-3xl sm:text-4xl font-bold text-bana-green-dark mb-3">
            {APP_NAME}
          </h1>
          <p className="text-xl text-bana-green font-semibold mb-1">{messages.homeTagline}</p>
          <p className="text-gray-600">{messages.homeSecondaryTagline}</p>
        </section>

        <section aria-label="Choix du profil utilisateur">
          <h2 className="sr-only">Choisir votre profil</h2>
          <p className="text-center text-gray-700 mb-6 font-medium">{messages.chooseProfile}</p>
          <div className="grid gap-5">
            {ROLES.map((role) => (
              <RoleCard key={role.role} config={role} />
            ))}
          </div>
        </section>

        <section className="mt-8 text-center">
          <Link
            href="/demo"
            className="mb-4 inline-flex min-h-14 items-center justify-center rounded-xl bg-bana-orange px-6 font-bold text-white"
          >
            Essayer la démo sans compte →
          </Link>
          <br />
          <a
            href="/auth/login"
            className="text-bana-green font-semibold hover:underline"
          >
            {messages.login} →
          </a>
        </section>
      </main>

      <footer className="border-t border-bana-green/10 py-6 text-center text-sm text-gray-500">
        <p>© {new Date().getFullYear()} {APP_NAME} — Open source</p>
      </footer>
    </div>
  );
}
