"use client";

import { useEffect, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { Order } from "@/lib/types";
import { getAppMessages } from "@/lib/i18n";
import { useLocale } from "@/contexts/LocaleContext";
import ConfirmBar from "@/components/voice/ConfirmBar";
import SayButton from "@/components/voice/SayButton";
import AlertsPermission from "@/components/alerts/AlertsPermission";
import AlertSoundGate from "@/components/alerts/AlertSoundGate";
import { chimeDurationMs, signalAlert } from "@/components/alerts/signal";
import { say } from "@/components/voice/speak";
import { spokenMessage } from "@/lib/spoken";
import { isFarmerActionable, latestRequestGuard, newFarmerOrders } from "@/lib/alerts";
import { useLiveTable } from "@/lib/useLiveTable";

export default function FarmerOrders() {
  const { profile } = useAuth();
  const { locale } = useLocale();
  const messages = getAppMessages(locale);
  const [orders, setOrders] = useState<Order[]>([]);
  const [actionError, setActionError] = useState("");
  const [refusing, setRefusing] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // Commandes à accepter déjà vues (référence des alertes) ; null avant le premier chargement.
  const seenPending = useRef<Set<string> | null>(null);
  const [newOrder, setNewOrder] = useState(false);
  const startRequest = useRef(latestRequestGuard());
  // Heure du dernier changement de la liste : un toucher juste après viserait peut-être une autre carte.
  const listChangedAt = useRef(0);

  const load = async () => {
    if (!profile) return;
    const isLatest = startRequest.current();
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
    // Une réponse plus ancienne qu'un autre chargement en cours ne doit ni s'afficher ni sonner.
    if (!isLatest()) return;
    const list = (data as Order[]) || [];
    const firstLoad = seenPending.current === null;
    const fresh = newFarmerOrders(seenPending.current, list);
    const actionable = list.filter(isFarmerActionable);
    const before = seenPending.current;
    if (before && (before.size !== actionable.length || actionable.some((o) => !before.has(o.id)))) {
      listChangedAt.current = Date.now();
    }
    seenPending.current = new Set(actionable.map((o) => o.id));
    setOrders(list);
    setActionError("");
    if (fresh.length > 0) {
      // Son, vibration, notification si l'application est en arrière-plan, puis la phrase dite.
      setNewOrder(true);
      signalAlert("order", "Bana-Bana", messages.farmerNewOrder, `farmer-order-${fresh[0]}`, "/agriculteur#commandes");
      setTimeout(() => void say(spokenMessage(locale, "farmerNewOrder"), locale), chimeDurationMs("order"));
    } else if (firstLoad && actionable.length > 0) {
      // Ouverture (ou toucher d'une notification) avec des commandes en attente : bandeau, sans son.
      setNewOrder(true);
    }
  };

  // Nouvelle commande payée, annulation par l'acheteur ou par les délais : la liste suit seule.
  useLiveTable("orders", profile?.id, () => void load());

  useEffect(() => {
    load();
  }, [profile]);

  /** Accepter (confirm_order) ou refuser (refuse_order) : fonctions SQL transactionnelles. */
  const decide = async (id: string, rpc: "confirm_order" | "refuse_order") => {
    // La liste vient de bouger sous le doigt : on ignore ce toucher, la personne retouchera.
    if (Date.now() - listChangedAt.current < 700) return;
    setNewOrder(false);
    setBusy(true);
    const supabase = createClient();
    const { error } = await supabase.rpc(rpc, { p_order_id: id });
    setBusy(false);
    setRefusing(null);
    if (error) {
      // Jamais le message technique de la base : un message simple et traduit. La commande a pu
      // changer entre-temps (annulée par l'acheteur, annonce masquée) : on recharge la liste.
      if (error.hint === "product_hidden") {
        setActionError(messages.farmerOrderHiddenError);
        void say(spokenMessage(locale, "farmerOrderHiddenError"), locale);
      } else {
        setActionError(messages.orderActionFailed);
      }
      await load();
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
      <AlertSoundGate />
      <AlertsPermission large />
      {/* Bandeau fixé en bas de l'écran (au-dessus du menu) : visible où que l'on soit sur la page,
          sans décaler la liste sous le doigt. Le gros bouton 📦 descend jusqu'aux commandes. */}
      {newOrder && pending.length > 0 && (
        <div
          role="alert"
          className="fixed inset-x-3 bottom-24 z-50 mx-auto flex max-w-lg items-center gap-2 rounded-2xl border-4 border-ink bg-bana-gold p-3 text-ink shadow-xl"
        >
          <button
            type="button"
            onClick={() => {
              document.getElementById("commandes")?.scrollIntoView({ behavior: "smooth" });
              setNewOrder(false);
            }}
            aria-label={messages.farmerOrders}
            className="flex h-16 w-16 shrink-0 items-center justify-center rounded-xl bg-white text-4xl"
          >
            <span aria-hidden="true">📦</span>
          </button>
          <p className="flex-1 text-lg font-bold">{messages.farmerNewOrder}</p>
          <SayButton textKey="farmerNewOrder" className="bg-white" />
        </div>
      )}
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
