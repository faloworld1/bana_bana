"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import RoleNav, { RoleHeader } from "@/components/RoleNav";
import RequireAuth from "@/components/RequireAuth";
import { createClient } from "@/lib/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { Product } from "@/lib/types";
import { FR } from "@/lib/i18n";

export default function ProduitPage({ params }: { params: { id: string } }) {
  const { profile } = useAuth();
  const router = useRouter();
  const [product, setProduct] = useState<Product | null>(null);
  const [quantite, setQuantite] = useState("1");
  const [adresse, setAdresse] = useState("");
  const [notes, setNotes] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const load = async () => {
      const supabase = createClient();
      const { data } = await supabase
        .from("products")
        .select("*, vendeur:users!products_user_id_fkey(*)")
        .eq("id", params.id)
        .single();
      setProduct(data as Product);
    };
    load();
  }, [params.id]);

  const order = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile || !product) return;
    setLoading(true);
    setError("");
    const qty = parseFloat(quantite);
    const prixTotal = qty * product.prix_kg;
    const supabase = createClient();

    const { error: err } = await supabase.from("orders").insert({
      product_id: product.id,
      acheteur_id: profile.id,
      quantite: qty,
      prix_total: prixTotal,
      adresse_livraison: adresse,
      notes: notes || null,
      statut: "en_attente",
    });

    if (err) {
      setError(err.message);
      setLoading(false);
      return;
    }
    router.push("/acheteur/commandes");
  };

  if (!product) {
    return (
      <RequireAuth role="acheteur">
        <div className="min-h-screen flex items-center justify-center">Chargement...</div>
      </RequireAuth>
    );
  }

  const vendeur = product.vendeur;

  return (
    <RequireAuth role="acheteur">
      <div className="min-h-screen bg-gray-50 pb-20">
        <RoleHeader title={product.nom} />
        <main className="max-w-lg mx-auto">
          <div className="relative aspect-video bg-gray-100">
            {product.photo_url ? (
              <Image src={product.photo_url} alt={product.nom} fill className="object-cover" />
            ) : (
              <div className="flex items-center justify-center h-full text-6xl">🌿</div>
            )}
          </div>
          <div className="px-4 py-4 space-y-4">
            <div>
              <p className="text-2xl font-bold text-bana-green">
                {product.prix_kg} CFA/kg
              </p>
              <p className="text-gray-600">
                {product.quantite} kg disponible · {product.commune}
              </p>
            </div>

            {vendeur && (
              <div className="bg-white rounded-xl p-3">
                <p className="text-sm text-gray-500">{FR.seller}</p>
                <p className="font-semibold">{vendeur.nom}</p>
                <p className="text-sm">⭐ {vendeur.note_moyenne || "—"} / 5</p>
              </div>
            )}

            <form onSubmit={order} className="space-y-3">
              {error && (
                <div className="bg-red-50 text-red-700 px-3 py-2 rounded-lg text-sm">{error}</div>
              )}
              <div>
                <label className="text-sm font-medium">Quantité (kg)</label>
                <input
                  type="number"
                  required
                  min="0.1"
                  max={product.quantite}
                  step="0.1"
                  value={quantite}
                  onChange={(e) => setQuantite(e.target.value)}
                  className="w-full px-4 py-3 rounded-xl border mt-1"
                />
              </div>
              <div>
                <label className="text-sm font-medium">{FR.deliveryAddress}</label>
                <input
                  required
                  value={adresse}
                  onChange={(e) => setAdresse(e.target.value)}
                  className="w-full px-4 py-3 rounded-xl border mt-1"
                  placeholder="Adresse à Dakar..."
                />
              </div>
              <div>
                <label className="text-sm font-medium">{FR.notes}</label>
                <textarea
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full px-4 py-3 rounded-xl border mt-1"
                  rows={2}
                />
              </div>
              <p className="font-bold text-lg">
                Total : {(parseFloat(quantite || "0") * product.prix_kg).toLocaleString()} CFA
              </p>
              <button
                type="submit"
                disabled={loading}
                className="w-full bg-bana-orange text-white py-4 rounded-xl font-bold disabled:opacity-50"
              >
                {loading ? "..." : FR.confirmOrder}
              </button>
            </form>
          </div>
        </main>
        <RoleNav />
      </div>
    </RequireAuth>
  );
}
