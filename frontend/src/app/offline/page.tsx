import Link from "next/link";
import Header from "@/components/Header";
import type { Metadata } from "next";
import { PAGE_META } from "@/lib/i18n";

export const metadata: Metadata = { title: PAGE_META.offline.title, robots: { index: false } };

export default function OfflinePage() {
  return (
    <div className="min-h-screen flex flex-col">
      <Header />
      <main className="flex-1 max-w-lg mx-auto w-full px-4 py-16 text-center">
        <div className="text-6xl mb-4">📡</div>
        <h1 className="text-2xl font-bold text-bana-green-dark mb-2">
          Connexion indisponible
        </h1>
        <p className="text-gray-700 mb-2">
          Amul connexion internet — Pas de connexion internet
        </p>
        <p className="text-sm text-gray-500 mb-8">
          Certaines pages sont disponibles hors ligne. Réessayez quand la
          connexion revient.
        </p>
        <Link
          href="/"
          className="inline-block bg-bana-green text-white px-6 py-3 rounded-xl font-semibold"
        >
          Retour à l&apos;accueil
        </Link>
      </main>
    </div>
  );
}
