"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useAuth } from "@/contexts/AuthContext";
import { FR } from "@/lib/i18n";
import { safeReturnPath, withReturnPath } from "@/lib/returnPath";

export default function LoginForm() {
  const { signIn } = useAuth();
  const router = useRouter();
  const next = useSearchParams().get("next");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError("");
    const { error: err } = await signIn(email, password);
    if (err) {
      setError(err);
      setLoading(false);
      return;
    }
    // Sans adresse de retour, l'accueil envoie vers l'espace du rôle ; RequireAuth corrige un rôle qui ne correspond pas.
    router.push(safeReturnPath(next) ?? "/");
    router.refresh();
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {error && (
        <div className="bg-red-50 text-red-700 px-4 py-3 rounded-xl text-sm">{error}</div>
      )}
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">{FR.email}</label>
        <input
          type="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className="w-full px-4 py-3 rounded-xl border border-gray-200 focus:border-bana-green focus:ring-1 focus:ring-bana-green outline-none"
          placeholder="exemple@email.com"
        />
      </div>
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">{FR.password}</label>
        <input
          type="password"
          required
          minLength={6}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          className="w-full px-4 py-3 rounded-xl border border-gray-200 focus:border-bana-green focus:ring-1 focus:ring-bana-green outline-none"
        />
      </div>
      <button
        type="submit"
        disabled={loading}
        className="w-full bg-bana-green text-white py-3 rounded-xl font-semibold hover:bg-bana-green-light disabled:opacity-50 transition-colors"
      >
        {loading ? "..." : FR.login}
      </button>
      <p className="text-center text-sm text-gray-600">
        Pas de compte ?{" "}
        <Link href={withReturnPath("/auth/register", next)} className="text-bana-green font-semibold">
          {FR.register}
        </Link>
      </p>
    </form>
  );
}
