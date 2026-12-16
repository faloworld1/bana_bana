"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import { createClient } from "@/lib/supabase/client";
import { Product } from "@/lib/types";
import { getAppMessages } from "@/lib/i18n";
import { useAuth } from "@/contexts/AuthContext";
import { useLocale } from "@/contexts/LocaleContext";
import ConfirmBar from "@/components/voice/ConfirmBar";
import NumberStepper from "@/components/farmer/NumberStepper";
import SayButton from "@/components/voice/SayButton";
import CallTeamButton from "@/components/CallTeamButton";

/** Annonce avec son éventuel masquage par l'équipe (une ligne au plus). */
type FarmerProduct = Product & { moderation?: { motif: string } | { motif: string }[] | null };

function hiddenReason(product: FarmerProduct): string | null {
  const m = Array.isArray(product.moderation) ? product.moderation[0] : product.moderation;
  return m?.motif ?? null;
}

export default function FarmerProductList() {
  const { profile } = useAuth();
  const { locale } = useLocale();
  const messages = getAppMessages(locale);
  const [products, setProducts] = useState<FarmerProduct[]>([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState<{ id: string; quantite: string } | null>(null);
  const [error, setError] = useState("");

  const load = async () => {
    if (!profile) return;
    const supabase = createClient();
    const { data } = await supabase
      .from("products")
      .select("*, moderation:product_moderation(motif)")
      .eq("user_id", profile.id)
      .order("created_at", { ascending: false });
    setProducts((data as FarmerProduct[]) || []);
    setLoading(false);
  };

  useEffect(() => {
    load();
  }, [profile]);

  const toggleStatus = async (p: Product) => {
    const supabase = createClient();
    const newStatus = p.statut === "disponible" ? "epuise" : "disponible";
    const { error: updateError } = await supabase.from("products").update({ statut: newStatus }).eq("id", p.id);
    setError(updateError ? messages.stockSaveFailed : "");
    load();
  };

  /** Nouvelle quantité en stock, réglée aux boutons ± puis confirmée. */
  const saveQuantity = async () => {
    if (!editing) return;
    const quantite = Number(editing.quantite) || 0;
    const supabase = createClient();
    const { error: updateError } = await supabase
      .from("products")
      .update({ quantite, statut: quantite > 0 ? "disponible" : "epuise" })
      .eq("id", editing.id);
    setError(updateError ? messages.stockSaveFailed : "");
    setEditing(null);
    load();
  };

  if (loading) {
    return (
      <section id="produits" aria-label={messages.farmerProducts} className="scroll-mt-24">
        <p className="text-center py-8 animate-pulse">{messages.loading}</p>
      </section>
    );
  }

  if (products.length === 0) {
    return (
      <section id="produits" aria-label={messages.farmerProducts} className="scroll-mt-24 text-center py-12">
        <span className="text-5xl">🌱</span>
        <p className="mt-4 text-gray-600">{messages.emptyProducts}</p>
      </section>
    );
  }

  return (
    <section id="produits" aria-label={messages.farmerProducts} className="scroll-mt-24 space-y-3 pb-24">
      {error && (
        <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-base font-semibold text-red-700">
          <span aria-hidden="true">⛔ </span>
          {error}
        </p>
      )}
      {products.map((p) => (
        <div key={p.id} className="bg-white rounded-2xl shadow-sm overflow-hidden flex">
          {p.photo_url && (
            <div className="relative w-24 h-24 flex-shrink-0">
              <Image src={p.photo_url} alt={p.nom} fill className="object-cover" />
            </div>
          )}
          <div className="flex-1 p-3">
            <h3 className="font-bold text-lg">{p.nom}</h3>
            <p className="text-bana-green font-semibold">
              {p.prix_kg} CFA/kg · {p.quantite} kg
            </p>
            <p className="text-xs text-gray-500">{p.commune || p.localisation}</p>
            {hiddenReason(p) && (
              <div role="status" className="mt-1 flex items-center gap-2 rounded-lg bg-red-50 px-2 py-1 text-red-700">
                <span aria-hidden="true" className="text-3xl">🚫</span>
                <p className="flex-1 text-base font-semibold">
                  {messages.farmerProductHidden}
                  {/* Motif écrit par l'équipe, en français : l'essentiel est dans le message à écouter. */}
                  <span className="block font-normal">« {hiddenReason(p)} »</span>
                </p>
                <SayButton textKey="farmerProductHidden" />
                <CallTeamButton />
              </div>
            )}
            {editing?.id === p.id ? (
              <div className="mt-2 space-y-2">
                <p className="text-2xl font-bold">{editing.quantite || 0} kg</p>
                <NumberStepper
                  value={editing.quantite}
                  onChange={(value) => setEditing({ id: p.id, quantite: value })}
                  steps={[1, 10, 50]}
                  decreaseLabel={messages.decrease}
                  increaseLabel={messages.increase}
                  unit="kg"
                />
                <ConfirmBar
                  onConfirm={saveQuantity}
                  onCancel={() => setEditing(null)}
                  yesLabel={messages.yes}
                  noLabel={messages.no}
                />
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setEditing({ id: p.id, quantite: String(p.quantite) })}
                className="mt-2 min-h-12 w-full rounded-xl bg-bana-green/10 px-3 text-base font-semibold text-bana-green"
              >
                <span aria-hidden="true">⚖️ </span>
                {messages.changeStock}
              </button>
            )}
            <button
              type="button"
              onClick={() => toggleStatus(p)}
              className={`mt-2 min-h-12 px-4 rounded-full text-base font-medium ${
                p.statut === "disponible"
                  ? "bg-green-100 text-green-700"
                  : "bg-gray-100 text-gray-600"
              }`}
            >
              {p.statut === "disponible" ? messages.available : messages.soldOut}
            </button>
          </div>
        </div>
      ))}
    </section>
  );
}
