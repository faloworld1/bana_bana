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
import { getAppMessages } from "@/lib/i18n";
import { useLocale } from "@/contexts/LocaleContext";
import { getBrowserLocation, GpsCoordinates } from "@/lib/location";
import { createMarketplaceOrder, CreatedOrder } from "@/lib/api";

export default function ProduitPage({ params }: { params: { id: string } }) {
  const { profile } = useAuth();
  const { locale } = useLocale();
  const messages = getAppMessages(locale);
  const router = useRouter();
  const [product, setProduct] = useState<Product | null>(null);
  const [quantite, setQuantite] = useState("1");
  const [adresse, setAdresse] = useState("");
  const [notes, setNotes] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [deliveryLocation, setDeliveryLocation] = useState<GpsCoordinates | null>(null);
  const [capturingGps, setCapturingGps] = useState(false);
  const [createdOrder, setCreatedOrder] = useState<CreatedOrder | null>(null);

  useEffect(() => {
    const load = async () => {
      const supabase = createClient();
      const { data } = await supabase
        .from("products")
        .select("*, vendeur:users!products_user_id_fkey(id, nom, note_moyenne)")
        .eq("id", params.id)
        .single();
      setProduct(data as Product);
    };
    load();
  }, [params.id]);

  const order = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile || !product) return;
    if (!deliveryLocation) {
      setError(messages.gpsUnavailable);
      return;
    }
    setLoading(true);
    setError("");
    const qty = parseFloat(quantite);
    const supabase = createClient();
    try {
      const { data: { session }, error: sessionError } = await supabase.auth.getSession();
      if (sessionError) throw sessionError;
      if (!session) throw new Error("Reconnectez-vous pour passer commande.");
      const created = await createMarketplaceOrder(session.access_token, {
        product_id: product.id,
        quantite: qty,
        adresse_livraison: adresse,
        notes: notes || null,
        delivery_location: deliveryLocation,
      });
      setCreatedOrder(created);
    } catch (orderError) {
      setError(orderError instanceof Error ? orderError.message : "Commande impossible.");
    } finally {
      setLoading(false);
    }
  };

  const captureGps = async () => {
    setCapturingGps(true);
    setError("");
    const result = await getBrowserLocation();
    if (result.ok) {
      setDeliveryLocation(result.coordinates);
    } else {
      setError(messages.gpsUnavailable);
    }
    setCapturingGps(false);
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

            {createdOrder ? (
              <section className="space-y-3 rounded-2xl bg-white p-4 shadow-sm" aria-live="polite">
                <h2 className="text-lg font-bold text-bana-green">Commande créée — paiement en attente</h2>
                <p>Produits : {createdOrder.montant_produits.toLocaleString()} CFA</p>
                <p>
                  Livraison : {createdOrder.frais_livraison_xof.toLocaleString()} CFA
                  {" "}({createdOrder.distance_estimee ? "environ " : ""}
                  {(createdOrder.distance_livraison_m / 1000).toFixed(1)} km)
                </p>
                <p className="text-lg font-bold">
                  Total : {createdOrder.prix_total.toLocaleString()} CFA
                </p>
                <p className="text-sm text-amber-700">
                  Paiement simulé uniquement : aucun transfert d’argent réel.
                </p>
                <button
                  type="button"
                  onClick={() => router.push("/acheteur/commandes")}
                  className="min-h-16 w-full rounded-xl bg-bana-orange py-3 font-bold text-white"
                >
                  Aller à mes commandes pour simuler le paiement
                </button>
              </section>
            ) : <form onSubmit={order} className="space-y-3">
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
              <section className="rounded-xl bg-white p-3" aria-live="polite">
                <p className="mb-2 text-sm text-gray-600">{messages.gpsHint}</p>
                <button
                  type="button"
                  onClick={captureGps}
                  disabled={capturingGps}
                  className="min-h-16 w-full rounded-xl bg-bana-green px-3 font-bold text-white disabled:opacity-60"
                >
                  📍 {capturingGps ? messages.loading : deliveryLocation ? messages.gpsCaptured : messages.captureGps}
                </button>
              </section>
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
                Produits : {(parseFloat(quantite || "0") * product.prix_kg).toLocaleString()} CFA
              </p>
              <p className="text-sm text-gray-600">
                Livraison : 500 CFA + 100 CFA/km + 100 CFA/kg. Calculée par Google Maps à partir du GPS; l’adresse texte n’est pas envoyée.
              </p>
              <button
                type="submit"
                disabled={loading || !deliveryLocation}
                className="w-full bg-bana-orange text-white py-4 rounded-xl font-bold disabled:opacity-50"
              >
                {loading ? messages.loading : FR.confirmOrder}
              </button>
            </form>}
          </div>
        </main>
        <RoleNav />
      </div>
    </RequireAuth>
  );
}
