"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import Header from "@/components/Header";
import RoleCard from "@/components/RoleCard";
import { useAuth } from "@/contexts/AuthContext";
import {
  APP_NAME,
  APP_TAGLINE_FR,
  APP_TAGLINE_WOLOF,
  ROLES,
} from "@/lib/constants";

export default function HomePage() {
  const { user, profile, loading } = useAuth();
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
        <section className="text-center mb-10">
          <div className="inline-block bg-bana-gold/30 text-bana-green-dark px-4 py-1.5 rounded-full text-sm font-medium mb-4">
            Plateforme agricole · PWA
          </div>
          <h1 className="text-3xl sm:text-4xl font-bold text-bana-green-dark mb-3">
            {APP_NAME}
          </h1>
          <p className="text-xl text-bana-green font-semibold mb-1">
            {APP_TAGLINE_WOLOF}
          </p>
          <p className="text-gray-600">{APP_TAGLINE_FR}</p>
        </section>

        <section aria-label="Choix du profil utilisateur">
          <h2 className="sr-only">Choisir votre profil</h2>
          <p className="text-center text-gray-700 mb-6 font-medium">
            Tànn sa profil · Choisissez votre profil
          </p>
          <div className="grid gap-5">
            {ROLES.map((role) => (
              <RoleCard key={role.role} config={role} />
            ))}
          </div>
        </section>

        <section className="mt-8 text-center">
          <a
            href="/auth/login"
            className="text-bana-green font-semibold hover:underline"
          >
            Connexion / Inscription →
          </a>
        </section>
      </main>

      <footer className="border-t border-bana-green/10 py-6 text-center text-sm text-gray-500">
        <p>© {new Date().getFullYear()} {APP_NAME} — Open source</p>
      </footer>
    </div>
  );
}
