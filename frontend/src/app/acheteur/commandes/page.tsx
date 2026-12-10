"use client";

import { useEffect, useState } from "react";
import RoleNav, { RoleHeader } from "@/components/RoleNav";
import RequireAuth from "@/components/RequireAuth";
import RatingForm from "@/components/buyer/RatingForm";
import { createClient } from "@/lib/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { Order } from "@/lib/types";
import { FR } from "@/lib/i18n";
import { getAppMessages } from "@/lib/i18n";
import { useLocale } from "@/contexts/LocaleContext";
import { simulateMarketplacePayment } from "@/lib/api";

const STATUS: Record<string, string> = {
  en_attente: FR.pending,
  confirmee: FR.confirmed,
  en_livraison: FR.inDelivery,
  livree: FR.delivered,
  annulee: FR.cancelled,
};

export default function CommandesPage() {
  const { profile } = useAuth();
  const { locale } = useLocale();
  const messages = getAppMessages(locale);
  const [orders, setOrders] = useState<Order[]>([]);
  const [deliveryCodes, setDeliveryCodes] = useState<Record<string, string>>({});
  const [error, setError] = useState("");
  const [payingOrderId, setPayingOrderId] = useState<string | null>(null);

  const load = async () => {
    if (!profile) return;
    const supabase = createClient();
    const { data, error: ordersError } = await supabase
      .from("orders")
      .select("*, product:products(*, vendeur:users!products_user_id_fkey(id, nom))")
      .eq("acheteur_id", profile.id)
      .order("created_at", { ascending: false });
    if (ordersError) {
      setError(ordersError.message);
      return;
    }
    setOrders((data as Order[]) || []);

    const orderIds = (data || []).map((order) => order.id);
    if (orderIds.length === 0) {
      setDeliveryCodes({});
      setError("");
      return;
    }
    const { data: codes, error: codesError } = await supabase
      .from("delivery_codes")
      .select("order_id, code")
      .in("order_id", orderIds);
    if (codesError) {
      setError(codesError.message);
      return;
    }
    setDeliveryCodes(
      Object.fromEntries((codes || []).map((item) => [item.order_id, item.code]))
    );
    setError("");
  };

  useEffect(() => {
    load();
  }, [profile]);

  const simulatePayment = async (orderId: string) => {
    setPayingOrderId(orderId);
    setError("");
    try {
      const supabase = createClient();
      const { data: { session }, error: sessionError } = await supabase.auth.getSession();
      if (sessionError) throw sessionError;
      if (!session) throw new Error("Reconnectez-vous pour simuler le paiement.");
      await simulateMarketplacePayment(session.access_token, orderId);
      await load();
    } catch (paymentError) {
      setError(paymentError instanceof Error ? paymentError.message : "Paiement impossible.");
    } finally {
      setPayingOrderId(null);
    }
  };

  return (
    <RequireAuth role="acheteur">
      <div className="min-h-screen bg-gray-50 pb-20">
        <RoleHeader title={FR.myOrders} />
        <main className="max-w-lg mx-auto px-4 py-4 space-y-3">
          {error && (
            <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
              {error}
            </p>
          )}
          {orders.length === 0 ? (
            <p className="text-center py-12 text-gray-500">Aucune commande</p>
          ) : (
            orders.map((o) => (
              <div key={o.id} className="bg-white rounded-2xl p-4 shadow-sm">
                <div className="flex justify-between">
                  <h3 className="font-bold">{o.product?.nom}</h3>
                  <span className="text-xs bg-gray-100 px-2 py-1 rounded-full">
                    {STATUS[o.statut]}
                  </span>
                </div>
                <p className="text-sm text-gray-600">
                  {o.quantite} kg · {o.prix_total.toLocaleString()} CFA
                </p>
                <p className="text-xs text-gray-600">
                  Produits : {(o.montant_produits ?? o.prix_total).toLocaleString()} CFA
                  {" · "}Livraison : {(o.frais_livraison_xof ?? 0).toLocaleString()} CFA
                </p>
                <p className="text-xs text-gray-400">
                  Vendeur : {o.product?.vendeur?.nom}
                </p>
                {o.paiement_statut && (
                  <p className="mt-2 text-sm font-medium text-bana-green">
                    {o.paiement_statut === "non_paye" && messages.paymentPending}
                    {o.paiement_statut === "legacy" && messages.paymentLegacy}
                    {o.paiement_statut === "escrowe_demo" && messages.paymentEscrowedDemo}
                    {o.paiement_statut === "libere_demo" && messages.paymentReleasedDemo}
                    {o.paiement_statut === "rembourse_demo" && messages.paymentRefundedDemo}
                  </p>
                )}
                {o.paiement_statut === "non_paye" && o.statut === "en_attente" && (
                  <div className="mt-2 rounded-xl bg-amber-50 p-3">
                    <p className="mb-2 text-xs text-amber-800">{messages.walletNoRealTransfer}</p>
                    <button
                      type="button"
                      onClick={() => simulatePayment(o.id)}
                      disabled={payingOrderId === o.id}
                      className="min-h-14 w-full rounded-lg bg-bana-orange px-3 font-semibold text-white disabled:opacity-60"
                    >
                      {payingOrderId === o.id ? "..." : messages.simulatePayment}
                    </button>
                  </div>
                )}
                {deliveryCodes[o.id] && (
                  <div className="mt-3 rounded-xl bg-bana-orange/10 p-3 text-center">
                    <p className="text-sm font-semibold">{FR.deliveryCode}</p>
                    <p className="my-1 text-2xl font-bold tracking-[0.4em]">
                      {deliveryCodes[o.id]}
                    </p>
                    <p className="text-xs text-gray-600">{FR.deliveryCodeHint}</p>
                  </div>
                )}
                {o.statut === "livree" && o.product?.vendeur && (
                  <RatingForm
                    orderId={o.id}
                    vendeurId={o.product.user_id}
                    onRated={load}
                  />
                )}
              </div>
            ))
          )}
        </main>
        <RoleNav />
      </div>
    </RequireAuth>
  );
}
