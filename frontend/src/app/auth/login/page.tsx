import { Suspense } from "react";
import Link from "next/link";
import LoginForm from "@/components/auth/LoginForm";
import Header from "@/components/Header";
import { PAGE_META } from "@/lib/i18n";
import { publicPageMetadata } from "@/lib/site";

export const metadata = publicPageMetadata(PAGE_META.login, "/auth/login");

export default function LoginPage() {
  return (
    <div className="min-h-screen flex flex-col bg-bana-cream">
      <Header />
      <main className="flex-1 max-w-md mx-auto w-full px-4 py-8">
        <h1 className="text-2xl font-bold text-bana-green-dark mb-6 text-center">
          Connexion
        </h1>
        <div className="bg-white rounded-2xl shadow-md p-6">
          <Suspense fallback={<div>Chargement...</div>}>
            <LoginForm />
          </Suspense>
        </div>
        <p className="text-center mt-4">
          <Link href="/" className="text-sm text-gray-500 hover:text-bana-green">
            ← Retour à l&apos;accueil
          </Link>
        </p>
      </main>
    </div>
  );
}
