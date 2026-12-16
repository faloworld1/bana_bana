"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { FR, fillMessage } from "@/lib/i18n";
import {
  buyerStatusChanges,
  latestRequestGuard,
  statusMap,
  withoutSelfChanges,
  type OrderSnapshot,
} from "@/lib/alerts";
import { useLiveTable } from "@/lib/useLiveTable";
import { installAlertSoundUnlock, signalAlert } from "@/components/alerts/signal";

type Row = OrderSnapshot & { product?: { nom: string } | null };

/** Événement de page : les commandes de l'acheteur ont changé (la page « Mes commandes » recharge). */
export const ORDERS_CHANGED_EVENT = "bana:orders-changed";

/** Acheteur : un bandeau, un son et une vibration quand une de ses commandes avance. */
export default function BuyerOrderAlerts() {
  const { profile } = useAuth();
  const buyerId = profile?.role === "acheteur" ? profile.id : null;
  const seen = useRef<Map<string, string> | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const startRequest = useRef(latestRequestGuard());

  useEffect(() => installAlertSoundUnlock(), []);

  const load = useCallback(async () => {
    if (!buyerId) return;
    const isLatest = startRequest.current();
    const { data, error } = await createClient()
      .from("orders")
      .select("id, statut, paiement_statut, product:products(nom)")
      .eq("acheteur_id", buyerId);
    if (error || !data || !isLatest()) return;
    const rows = data as unknown as Row[];
    const changes = withoutSelfChanges(buyerStatusChanges(seen.current, rows));
    seen.current = statusMap(rows);
    const last = changes[changes.length - 1];
    if (!last) return;
    const produit = rows.find((r) => r.id === last.id)?.product?.nom ?? "Bana-Bana";
    const text = fillMessage(FR.buyerOrderAlert[last.statut], { produit });
    setToast(text);
    signalAlert("info", "Bana-Bana", text, `order-${last.id}`, "/acheteur/commandes");
  }, [buyerId]);

  useEffect(() => {
    seen.current = null;
    void load();
  }, [load]);
  // Un seul abonnement pour tout l'espace acheteur ; la page « Mes commandes » suit cet événement.
  useLiveTable(
    "orders",
    buyerId,
    () => void load().then(() => window.dispatchEvent(new Event(ORDERS_CHANGED_EVENT))),
    buyerId ? `acheteur_id=eq.${buyerId}` : undefined
  );

  if (!toast) return null;
  return (
    <div
      role="status"
      className="fixed inset-x-0 bottom-20 z-50 mx-auto flex max-w-md items-center gap-3 rounded-2xl bg-ink px-4 py-3 text-white shadow-lg"
    >
      <span aria-hidden="true" className="text-2xl">🔔</span>
      <p className="flex-1 text-sm font-semibold">{toast}</p>
      <Link
        href="/acheteur/commandes"
        onClick={() => setToast(null)}
        className="inline-flex min-h-12 items-center rounded-full bg-white px-3 text-sm font-semibold text-ink"
      >
        {FR.seeMyOrders}
      </Link>
      <button
        type="button"
        onClick={() => setToast(null)}
        aria-label={FR.close}
        className="flex h-12 w-12 items-center justify-center rounded-full text-xl"
      >
        <span aria-hidden="true">✕</span>
      </button>
    </div>
  );
}
