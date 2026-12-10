"use client";

import Link from "next/link";
import { useState } from "react";

type DemoRole = "acheteur" | "agriculteur" | "livreur";
type DemoStage =
  | "catalogue"
  | "commande"
  | "sequestre"
  | "confirmee"
  | "acceptee"
  | "en_livraison"
  | "livree";

const DELIVERY_CODE = "4821";
const PRODUCT_PRICE = 1700;
const PRODUCT_QUANTITY = 20;
const DELIVERY_DISTANCE_KM = 12;
const PRODUCT_TOTAL = PRODUCT_PRICE * PRODUCT_QUANTITY;
const DELIVERY_FEE =
  500 + 100 * DELIVERY_DISTANCE_KM + 100 * PRODUCT_QUANTITY;
const COMMISSION = Math.round(PRODUCT_TOTAL * 0.05);
const formatCfa = (amount: number) =>
  new Intl.NumberFormat("fr-FR").format(amount);

const ROLES: { id: DemoRole; label: string; icon: string }[] = [
  { id: "acheteur", label: "Acheteur", icon: "🛒" },
  { id: "agriculteur", label: "Agriculteur", icon: "🌱" },
  { id: "livreur", label: "Livreur", icon: "🛵" },
];

export default function DemoPage() {
  const [role, setRole] = useState<DemoRole>("acheteur");
  const [stage, setStage] = useState<DemoStage>("catalogue");
  const [enteredCode, setEnteredCode] = useState("");
  const [error, setError] = useState("");

  const resetDemo = () => {
    setRole("acheteur");
    setStage("catalogue");
    setEnteredCode("");
    setError("");
  };

  const completeDelivery = () => {
    if (enteredCode !== DELIVERY_CODE) {
      setError("Code incorrect. Dans la vue Acheteur, relevez le code puis réessayez.");
      return;
    }
    setStage("livree");
    setError("");
  };

  const action = (
    label: string,
    nextStage: DemoStage,
    className = "bg-bana-green"
  ) => (
    <button
      type="button"
      onClick={() => {
        setStage(nextStage);
        setError("");
      }}
      className={`min-h-16 w-full rounded-xl px-4 py-3 font-bold text-white ${className}`}
    >
      {label}
    </button>
  );

  return (
    <main className="min-h-screen bg-bana-cream px-4 py-6 pb-12">
      <div className="mx-auto max-w-2xl space-y-5">
        <header className="rounded-2xl bg-bana-green-dark p-5 text-white">
          <Link href="/" className="text-sm underline underline-offset-4">
            ← Bana-Bana
          </Link>
          <h1 className="mt-3 text-2xl font-bold">Démo interactive</h1>
          <p className="mt-2 text-sm">
            Parcours fictif, sans compte, Supabase, GPS ni paiement réel.
          </p>
        </header>

        <section className="rounded-2xl bg-white p-4 shadow-sm">
          <h2 className="mb-3 font-bold">Choisir le rôle à présenter</h2>
          <div className="grid grid-cols-3 gap-2">
            {ROLES.map((item) => (
              <button
                key={item.id}
                type="button"
                aria-pressed={role === item.id}
                onClick={() => {
                  setRole(item.id);
                  setError("");
                }}
                className={`min-h-16 rounded-xl px-2 py-2 text-sm font-semibold ${
                  role === item.id
                    ? "bg-bana-green text-white"
                    : "bg-gray-100 text-gray-700"
                }`}
              >
                <span aria-hidden="true" className="mr-1">{item.icon}</span>
                {item.label}
              </button>
            ))}
          </div>
        </section>

        <section className="rounded-2xl bg-white p-5 shadow-sm" aria-live="polite">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-sm font-semibold text-bana-green">
                {role === "acheteur" && "Espace acheteur"}
                {role === "agriculteur" && "Espace agriculteur"}
                {role === "livreur" && "Espace livreur"}
              </p>
              <h2 className="mt-1 text-xl font-bold">
                {stage === "catalogue" && "Tomates fraîches"}
                {stage === "commande" && "Commande créée"}
                {stage === "sequestre" && "Paiement simulé en séquestre"}
                {stage === "confirmee" && "Mission disponible"}
                {stage === "acceptee" && "Mission acceptée"}
                {stage === "en_livraison" && "Livraison en cours"}
                {stage === "livree" && "Livraison terminée"}
              </h2>
            </div>
            <span className="rounded-full bg-amber-100 px-3 py-1 text-xs font-bold text-amber-900">
              SIMULATION
            </span>
          </div>

          <div className="mt-4 rounded-xl bg-gray-50 p-4">
            <p className="font-semibold">Récolte de Mariama · Thiès</p>
            <p className="mt-1 text-sm text-gray-600">
              {formatCfa(PRODUCT_PRICE)} CFA/kg · {PRODUCT_QUANTITY} kg
            </p>
            <div className="mt-3 space-y-1 border-t border-gray-200 pt-3 text-sm">
              <p className="flex justify-between">
                <span>Produits</span><span>{formatCfa(PRODUCT_TOTAL)} CFA</span>
              </p>
              <p className="flex justify-between">
                <span>Livraison ({DELIVERY_DISTANCE_KM} km, {PRODUCT_QUANTITY} kg)</span>
                <span>{formatCfa(DELIVERY_FEE)} CFA</span>
              </p>
              <p className="flex justify-between border-t border-gray-200 pt-2 font-bold">
                <span>Total fictif</span>
                <span>{formatCfa(PRODUCT_TOTAL + DELIVERY_FEE)} CFA</span>
              </p>
            </div>
            <p className="mt-3 text-xs text-gray-500">
              Barème démo : 500 CFA + 100 CFA/km + 100 CFA/kg. Commission plateforme : 5 % sur les produits.
            </p>
          </div>

          <div className="mt-4 space-y-3">
            {role === "acheteur" && stage === "catalogue" &&
              action("Commander les tomates", "commande", "bg-bana-orange")}
            {role === "acheteur" && stage === "commande" &&
              action("Simuler le paiement", "sequestre", "bg-bana-orange")}
            {role === "acheteur" && stage === "sequestre" && (
              <p className="rounded-xl bg-amber-50 p-4 text-sm text-amber-900">
                Paiement de démonstration prêt. Passez au rôle agriculteur pour confirmer la commande.
              </p>
            )}
            {role === "acheteur" && stage === "en_livraison" && (
              <div className="rounded-xl bg-bana-orange/10 p-4 text-center">
                <p className="text-sm font-semibold">Votre code de livraison</p>
                <p className="my-2 text-3xl font-bold tracking-[0.4em]">{DELIVERY_CODE}</p>
                <p className="text-xs text-gray-600">À communiquer au livreur.</p>
              </div>
            )}
            {role === "acheteur" && stage === "livree" && (
              <p className="rounded-xl bg-green-50 p-4 font-semibold text-green-800">
                Commande livrée. Merci d’avoir utilisé Bana-Bana !
              </p>
            )}

            {role === "agriculteur" && stage === "sequestre" &&
              action("Confirmer la commande", "confirmee")}
            {role === "agriculteur" && stage === "confirmee" && (
              <p className="rounded-xl bg-green-50 p-4 text-sm text-green-800">
                Commande confirmée; la mission est proposée aux livreurs.
              </p>
            )}
            {role === "agriculteur" && stage === "livree" && (
              <div className="rounded-xl bg-green-50 p-4">
                <p className="font-semibold">Solde démo agricultrice</p>
                <p className="mt-1 text-2xl font-bold">
                  {formatCfa(PRODUCT_TOTAL - COMMISSION)} CFA
                </p>
                <p className="text-xs text-gray-600">
                  Après commission démo de {formatCfa(COMMISSION)} CFA.
                </p>
              </div>
            )}

            {role === "livreur" && stage === "confirmee" &&
              action("Accepter la mission", "acceptee", "bg-bana-earth")}
            {role === "livreur" && stage === "acceptee" &&
              action("Démarrer la livraison", "en_livraison", "bg-bana-orange")}
            {role === "livreur" && stage === "en_livraison" && (
              <div className="space-y-3">
                <p className="text-sm text-gray-700">
                  Demandez le code à l’acheteur. Il s’affiche uniquement dans sa vue.
                </p>
                <label htmlFor="demo-delivery-code" className="block text-sm font-semibold">
                  Code communiqué par l’acheteur
                </label>
                <input
                  id="demo-delivery-code"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={4}
                  value={enteredCode}
                  onChange={(event) => setEnteredCode(event.target.value.replace(/\D/g, "").slice(0, 4))}
                  className="min-h-14 w-full rounded-xl border px-4 text-center text-xl tracking-[0.4em]"
                />
                <button
                  type="button"
                  disabled={enteredCode.length !== 4}
                  onClick={completeDelivery}
                  className="min-h-16 w-full rounded-xl bg-bana-earth px-4 font-bold text-white disabled:opacity-50"
                >
                  Confirmer la livraison
                </button>
              </div>
            )}
            {role === "livreur" && stage === "livree" && (
              <div className="rounded-xl bg-green-50 p-4">
                <p className="font-semibold">Solde démo livreur</p>
                <p className="mt-1 text-2xl font-bold">{formatCfa(DELIVERY_FEE)} CFA</p>
              </div>
            )}

            {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
          </div>
        </section>

        <aside className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950">
          Démonstration isolée : ces montants et changements d’état sont fictifs, restent dans la page et ne créent ni commande réelle ni transfert Mobile Money.
        </aside>

        <div className="flex flex-wrap justify-between gap-3">
          <button
            type="button"
            onClick={resetDemo}
            className="min-h-14 rounded-xl border border-gray-300 bg-white px-4 font-semibold"
          >
            Recommencer la démo
          </button>
          <Link href="/" className="flex min-h-14 items-center px-3 font-semibold text-bana-green underline">
            Retour à l’accueil
          </Link>
        </div>
      </div>
    </main>
  );
}
