"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { afterAuthPath, withReturnPath } from "@/lib/returnPath";
import { useAuth } from "@/contexts/AuthContext";
import { REGIONS_SENEGAL } from "@/lib/constants";
import { FR } from "@/lib/i18n";
import { normalizeSenegalPhone } from "@/lib/phone";
import { isDatabaseSignupError } from "@/lib/orderErrors";
import { UserRole } from "@/lib/types";

export default function RegisterForm() {
  const { signUp } = useAuth();
  const router = useRouter();
  const searchParams = useSearchParams();
  const next = searchParams.get("next");
  const defaultRole = (searchParams.get("role") as UserRole) || "acheteur";

  const [form, setForm] = useState({
    email: "",
    password: "",
    nom: "",
    role: defaultRole as UserRole,
    telephone: "",
    commune: "",
  });
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    // Même règle qu'en base (users_normalize_phone) : on envoie le numéro au format +221.
    const telephone = normalizeSenegalPhone(form.telephone);
    if (!telephone) {
      setError(FR.phoneInvalid);
      return;
    }
    setLoading(true);
    setError("");
    const { error: err } = await signUp({ ...form, telephone });
    if (err) {
      // La base refuse (numéro, profil) : message simple plutôt que l'erreur anglaise de Supabase.
      setError(isDatabaseSignupError(err) ? FR.registerFailed : err);
      setLoading(false);
      return;
    }
    router.push(afterAuthPath(next, form.role));
    router.refresh();
  };

  const update = (key: string, value: string) =>
    setForm((f) => ({ ...f, [key]: value }));

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {error && (
        <div className="bg-red-50 text-red-700 px-4 py-3 rounded-xl text-sm">{error}</div>
      )}

      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">Profil</label>
        <div className="grid grid-cols-3 gap-2">
          {(["agriculteur", "acheteur", "livreur"] as UserRole[]).map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => update("role", r)}
              className={`py-2 px-2 rounded-xl text-xs font-semibold capitalize transition-colors ${
                form.role === r
                  ? "bg-bana-green text-white"
                  : "bg-gray-100 text-gray-600"
              }`}
            >
              {r}
            </button>
          ))}
        </div>
      </div>

      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">{FR.name}</label>
        <input
          required
          value={form.nom}
          onChange={(e) => update("nom", e.target.value)}
          className="w-full px-4 py-3 rounded-xl border border-gray-200 focus:border-bana-green outline-none"
        />
      </div>

      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">{FR.email}</label>
        <input
          type="email"
          required
          value={form.email}
          onChange={(e) => update("email", e.target.value)}
          className="w-full px-4 py-3 rounded-xl border border-gray-200 focus:border-bana-green outline-none"
        />
      </div>

      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">{FR.password}</label>
        <input
          type="password"
          required
          minLength={6}
          value={form.password}
          onChange={(e) => update("password", e.target.value)}
          className="w-full px-4 py-3 rounded-xl border border-gray-200 focus:border-bana-green outline-none"
        />
      </div>

      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">{FR.phone}</label>
        <input
          type="tel"
          required
          inputMode="tel"
          autoComplete="tel"
          aria-describedby="phone-help"
          value={form.telephone}
          onChange={(e) => update("telephone", e.target.value)}
          className="w-full px-4 py-3 rounded-xl border border-gray-200 focus:border-bana-green outline-none"
          placeholder="77 000 00 00"
        />
        <p id="phone-help" className="mt-1 text-xs text-gray-500">{FR.phoneHelp}</p>
      </div>

      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">{FR.commune}</label>
        <select
          required
          value={form.commune}
          onChange={(e) => update("commune", e.target.value)}
          className="w-full px-4 py-3 rounded-xl border border-gray-200 focus:border-bana-green outline-none bg-white"
        >
          <option value="">Choisir...</option>
          {REGIONS_SENEGAL.map((r) => (
            <option key={r} value={r}>{r}</option>
          ))}
        </select>
      </div>

      <button
        type="submit"
        disabled={loading}
        className="w-full bg-bana-green text-white py-3 rounded-xl font-semibold hover:bg-bana-green-light disabled:opacity-50"
      >
        {loading ? "..." : FR.register}
      </button>

      <p className="text-center text-sm text-gray-600">
        Déjà inscrit ?{" "}
        <Link href={withReturnPath("/auth/login", next)} className="text-bana-green font-semibold">
          {FR.login}
        </Link>
      </p>
    </form>
  );
}
