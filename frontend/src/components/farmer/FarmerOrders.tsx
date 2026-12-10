"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { Order } from "@/lib/types";
import { getAppMessages } from "@/lib/i18n";
import { useLocale } from "@/contexts/LocaleContext";
import ConfirmBar from "@/components/voice/ConfirmBar";

export default function FarmerOrders() {
  const { profile } = useAuth();
  const { locale } = useLocale();
  const messages = getAppMessages(locale);
  const [orders, setOrders] = useState<Order[]>([]);
  const [actionError, setActionError] = useState("");
  const [refusing, setRefusing] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = async () => {
    if (!profile) return;
    const supabase = createClient();
    const { data: products, error: productsError } = await supabase
      .from("products")
      .select("id")
      .eq("user_id", profile.id);
    if (productsError) {
      setActionError(messages.orderActionFailed);
      return;
    }
    if (!products?.length) {
      setOrders([]);
      setActionError("");
      return;
    }

    const ids = products.map((p) => p.id);
    const { data, error: ordersError } = await supabase
      .from("orders")
      .select("*, product:products(nom), acheteur:users!orders_acheteur_id_fkey(nom)")
      .in("product_id", ids)
      .order("created_at", { ascending: false });
    if (ordersError) {
      setActionError(messages.orderActionFailed);
      return;
    }
    setOrders((data as Order[]) || []);
    setActionError("");
  };

  useEffect(() => {
    load();
  }, [profile]);

  /** Accepter (confirm_order) ou refuser (refuse_order) : fonctions SQL transactionnelles. */
  const decide = async (id: string, rpc: "confirm_order" | "refuse_order") => {
    setBusy(true);
    const supabase = createClient();
    const { error } = await supabase.rpc(rpc, { p_order_id: id });
    setBusy(false);
    setRefusing(null);
    if (error) {
      // Jamais le message technique de la base : un message simple et traduit.
      setActionError(messages.orderActionFailed);
      return;
    }
    setActionError("");
    await load();
  };

  const pending = orders.filter(
    (o) =>
      o.statut === "en_attente" &&
      (o.paiement_statut === "escrowe_demo" || o.paiement_statut === "legacy")
  );

  return (
    <section id="commandes" aria-label={messages.farmerOrders} className="mb-6 scroll-mt-24">
      <h2 className="mb-3 text-lg font-bold">📦 {messages.farmerOrders}</h2>
      {actionError && (
        <p role="alert" className="mb-3 rounded-lg bg-red-50 px-3 py-2 text-base font-semibold text-red-700">
          <span aria-hidden="true">⛔ </span>
          {actionError}
        </p>
      )}
      {pending.length === 0 ? (
        <p className="rounded-xl bg-white p-4 text-base text-gray-700">{messages.noPendingOrders}</p>
      ) : (
        <div className="space-y-2">
          {pending.map((o) => (
            <div key={o.id} className="bg-white rounded-xl p-3 shadow-sm">
              <p className="text-lg font-semibold">{o.product?.nom}</p>
              <p className="text-base text-gray-700">
                {o.quantite} kg · {o.prix_total.toLocaleString()} CFA
              </p>
              {o.paiement_statut === "escrowe_demo" && (
                <p className="text-sm text-amber-800">{messages.simulatedPaymentNotice}</p>
              )}
              <p className="text-sm text-gray-600">
                {(o as Order & { acheteur?: { nom: string } }).acheteur?.nom}
              </p>
              {refusing === o.id ? (
                <div className="mt-2 space-y-2">
                  <p className="text-base font-semibold">{messages.refuseOrderQuestion}</p>
                  <ConfirmBar
                    onConfirm={() => decide(o.id, "refuse_order")}
                    onCancel={() => setRefusing(null)}
                    yesLabel={messages.yes}
                    noLabel={messages.no}
                    disabled={busy}
                  />
                </div>
              ) : (
                <div className="mt-2 grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => decide(o.id, "confirm_order")}
                    disabled={busy}
                    className="min-h-16 rounded-xl bg-bana-green text-lg font-bold text-white disabled:opacity-60"
                  >
                    <span aria-hidden="true">✅ </span>
                    {messages.confirmOrder}
                  </button>
                  <button
                    type="button"
                    onClick={() => setRefusing(o.id)}
                    disabled={busy}
                    className="min-h-16 rounded-xl bg-red-600 text-lg font-bold text-white disabled:opacity-60"
                  >
                    <span aria-hidden="true">❌ </span>
                    {messages.refuseOrder}
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
