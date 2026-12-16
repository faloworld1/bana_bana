"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import RoleNav, { RoleHeader } from "@/components/RoleNav";
import RequireAuth from "@/components/RequireAuth";
import RatingForm from "@/components/buyer/RatingForm";
import { createClient } from "@/lib/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import type { Order, OrderIssue } from "@/lib/types";
import { FR, getAppMessages } from "@/lib/i18n";
import { useLocale } from "@/contexts/LocaleContext";
import { simulateMarketplacePayment } from "@/lib/api";
import { buyerOrderErrorKey, showsDeliveryCode } from "@/lib/orderErrors";
import { forgetSelfChange, markSelfChange } from "@/lib/alerts";
import { ORDERS_CHANGED_EVENT } from "@/components/alerts/BuyerOrderAlerts";
import AlertsPermission from "@/components/alerts/AlertsPermission";

const STATUS: Record<string, { label: string; style: string }> = {
  en_attente: { label: FR.pending, style: "bg-amber-100 text-amber-900" },
  confirmee: { label: FR.confirmed, style: "bg-sky-100 text-sky-900" },
  en_livraison: { label: FR.inDelivery, style: "bg-sky-100 text-sky-900" },
  livree: { label: FR.delivered, style: "bg-bana-green/10 text-bana-green-dark" },
  annulee: { label: FR.cancelled, style: "bg-surface text-muted" },
};

// Fenêtre de signalement (la base vérifie la date exacte de livraison : 72 h).
const ISSUE_WINDOW_MS = 72 * 60 * 60 * 1000;

const cfa = (n: number) => `${n.toLocaleString("fr-FR")} F CFA`;

const hintMessage = (hint: string | undefined): string => FR[buyerOrderErrorKey(hint)];

function IssueForm({ orderId, onDone }: { orderId: string; onDone: (message: string, ok: boolean) => void }) {
  const [motif, setMotif] = useState("qualite");
  const [description, setDescription] = useState("");
  const [busy, setBusy] = useState(false);

  const send = async () => {
    setBusy(true);
    const { error } = await createClient().rpc("report_order_issue", {
      p_order_id: orderId,
      p_motif: motif,
      p_description: description.trim() || null,
    });
    setBusy(false);
    onDone(error ? hintMessage(error.hint) : FR.issueSent, !error);
  };

  return (
    <fieldset className="mt-3 space-y-3 rounded-xl border border-line p-3">
      <legend className="px-1 text-sm font-semibold">{FR.issueReasonLabel}</legend>
      <div className="flex flex-wrap gap-2">
        {Object.entries(FR.issueReasons).map(([value, label]) => (
          <button
            key={value}
            type="button"
            aria-pressed={motif === value}
            onClick={() => setMotif(value)}
            className={`min-h-12 rounded-full px-4 font-semibold ${
              motif === value ? "bg-ink text-white" : "border border-line"
            }`}
          >
            {label}
          </button>
        ))}
      </div>
      <label className="block text-sm">
        <span className="mb-1 block text-muted">{FR.issueDescription}</span>
        <textarea
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          maxLength={1000}
          rows={3}
          className="w-full rounded-xl border border-line px-3 py-2 outline-none focus:border-bana-green"
        />
      </label>
      <button
        type="button"
        onClick={() => void send()}
        disabled={busy}
        className="min-h-12 w-full rounded-full bg-bana-green font-semibold text-white disabled:opacity-50"
      >
        {busy ? "…" : FR.issueSend}
      </button>
    </fieldset>
  );
}

export default function CommandesPage() {
  const { profile } = useAuth();
  const { locale } = useLocale();
  const messages = getAppMessages(locale);
  const [orders, setOrders] = useState<Order[] | null>(null);
  const [deliveryCodes, setDeliveryCodes] = useState<Record<string, string>>({});
  const [issues, setIssues] = useState<Record<string, OrderIssue>>({});
  const [failed, setFailed] = useState(false);
  const [notice, setNotice] = useState<{ id: string; text: string; ok: boolean } | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [cancelling, setCancelling] = useState<string | null>(null);
  const [reporting, setReporting] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!profile) return;
    const supabase = createClient();
    const { data, error } = await supabase
      .from("orders")
      .select("*, product:products(*, vendeur:users!products_user_id_fkey(id, nom))")
      .eq("acheteur_id", profile.id)
      .order("created_at", { ascending: false });
    if (error) {
      setFailed(true);
      return;
    }
    const list = (data as Order[]) || [];
    const ids = list.map((o) => o.id);
    const [codes, reported] = ids.length
      ? await Promise.all([
          supabase.from("delivery_codes").select("order_id, code").in("order_id", ids),
          supabase
            .from("order_issues")
            .select("order_id, motif, description, statut, resolution, created_at")
            .in("order_id", ids),
        ])
      : [{ data: [], error: null }, { data: [], error: null }];
    if (codes.error || reported.error) {
      setFailed(true);
      return;
    }
    setFailed(false);
    setOrders(list);
    setDeliveryCodes(Object.fromEntries((codes.data || []).map((c) => [c.order_id, c.code])));
    setIssues(Object.fromEntries(((reported.data as OrderIssue[]) || []).map((i) => [i.order_id, i])));
  }, [profile]);

  useEffect(() => {
    void load();
  }, [load]);
  // Liste à jour quand le vendeur, le livreur ou les délais font avancer une commande
  // (abonnement unique tenu par BuyerOrderAlerts, dans la mise en page de l'espace acheteur).
  useEffect(() => {
    const reload = () => void load();
    window.addEventListener(ORDERS_CHANGED_EVENT, reload);
    return () => window.removeEventListener(ORDERS_CHANGED_EVENT, reload);
  }, [load]);

  const simulatePayment = async (orderId: string) => {
    setBusyId(orderId);
    setNotice(null);
    try {
      const supabase = createClient();
      const { data: { session }, error: sessionError } = await supabase.auth.getSession();
      if (sessionError) throw sessionError;
      if (!session) throw new Error("Reconnectez-vous pour simuler le paiement.");
      await simulateMarketplacePayment(session.access_token, orderId);
      await load();
    } catch (paymentError) {
      setNotice({
        id: orderId,
        text: paymentError instanceof Error ? paymentError.message : "Paiement impossible.",
        ok: false,
      });
    } finally {
      setBusyId(null);
    }
  };

  const cancel = async (orderId: string) => {
    setBusyId(orderId);
    markSelfChange(orderId); // sa propre annulation ne doit pas déclencher d'alerte
    const { error } = await createClient().rpc("cancel_order", { p_order_id: orderId });
    if (error) forgetSelfChange(orderId);
    setBusyId(null);
    setCancelling(null);
    setNotice({ id: orderId, text: error ? hintMessage(error.hint) : FR.orderCancelled, ok: !error });
    await load();
  };

  return (
    <RequireAuth role="acheteur">
      <div className="min-h-screen bg-white pb-24">
        <RoleHeader title={FR.myOrders} />
        <main className="mx-auto max-w-2xl space-y-3 px-4 py-4">
          <AlertsPermission />
          {failed ? (
            <div role="alert" className="space-y-3 rounded-2xl border border-line p-6 text-center">
              <p className="font-semibold">{FR.ordersLoadFailed}</p>
              <button
                type="button"
                onClick={() => void load()}
                className="min-h-12 rounded-full bg-bana-green px-6 font-semibold text-white"
              >
                {FR.retry}
              </button>
            </div>
          ) : orders === null ? (
            <p className="py-12 text-center text-muted">{messages.loading}</p>
          ) : orders.length === 0 ? (
            <div className="py-12 text-center">
              <p className="text-muted">{FR.noOrders}</p>
              <Link
                href="/acheteur"
                className="mt-4 inline-flex min-h-12 items-center rounded-full bg-bana-green px-6 font-semibold text-white"
              >
                {FR.browseProducts}
              </Link>
            </div>
          ) : (
            orders.map((o) => {
              const status = STATUS[o.statut] ?? STATUS.en_attente;
              const issue = issues[o.id];
              const deliveredAt = o.updated_at ? new Date(o.updated_at).getTime() : 0;
              const canReport =
                o.statut === "livree" && !issue && Date.now() - deliveredAt < ISSUE_WINDOW_MS;
              return (
                <article key={o.id} className="rounded-2xl border border-line p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h2 className="text-lg font-bold">{o.product?.nom}</h2>
                      <p className="text-sm text-muted">
                        {FR.orderSeller} : {o.product?.vendeur?.nom ?? "—"}
                      </p>
                    </div>
                    <span className={`shrink-0 rounded-full px-3 py-1 text-sm font-semibold ${status.style}`}>
                      {status.label}
                    </span>
                  </div>

                  <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1 text-sm">
                    <dt className="text-muted">{FR.orderProducts} ({o.quantite} kg)</dt>
                    <dd className="text-right">{cfa(o.montant_produits ?? o.prix_total)}</dd>
                    <dt className="text-muted">{FR.orderDelivery}</dt>
                    <dd className="text-right">{cfa(o.frais_livraison_xof ?? 0)}</dd>
                    <dt className="font-semibold">Total</dt>
                    <dd className="text-right font-bold">{cfa(o.prix_total)}</dd>
                  </dl>

                  {o.paiement_statut && o.paiement_statut !== "legacy" && (
                    <p className="mt-2 text-sm text-bana-green-dark">
                      {o.paiement_statut === "non_paye" && messages.paymentPending}
                      {o.paiement_statut === "escrowe_demo" && messages.paymentEscrowedDemo}
                      {o.paiement_statut === "libere_demo" && messages.paymentReleasedDemo}
                      {o.paiement_statut === "rembourse_demo" && messages.paymentRefundedDemo}
                    </p>
                  )}

                  {o.statut === "en_attente" && (
                    <p className="mt-2 text-sm text-muted">{FR.orderPendingDelay}</p>
                  )}
                  {o.statut === "confirmee" && (
                    <p className="mt-2 text-sm text-muted">{FR.orderConfirmedDelay}</p>
                  )}

                  {o.paiement_statut === "non_paye" && o.statut === "en_attente" && (
                    <div className="mt-3 rounded-xl bg-amber-50 p-3">
                      <p className="mb-2 text-sm text-amber-900">{messages.walletNoRealTransfer}</p>
                      <button
                        type="button"
                        onClick={() => void simulatePayment(o.id)}
                        disabled={busyId === o.id}
                        className="min-h-12 w-full rounded-full bg-bana-orange font-semibold text-white disabled:opacity-60"
                      >
                        {busyId === o.id ? "…" : messages.simulatePayment}
                      </button>
                    </div>
                  )}

                  {deliveryCodes[o.id] && showsDeliveryCode(o.statut) && (
                    <div className="mt-3 rounded-xl bg-surface p-3 text-center">
                      <p className="text-sm font-semibold">{FR.deliveryCode}</p>
                      <p className="my-1 text-3xl font-extrabold tracking-[0.4em]">{deliveryCodes[o.id]}</p>
                      <p className="text-sm text-muted">{FR.deliveryCodeHint}</p>
                    </div>
                  )}

                  {notice?.id === o.id && (
                    <p
                      role={notice.ok ? "status" : "alert"}
                      className={`mt-3 rounded-xl px-3 py-2 text-sm font-semibold ${
                        notice.ok ? "bg-bana-green/10 text-bana-green-dark" : "bg-red-50 text-red-700"
                      }`}
                    >
                      {notice.text}
                    </p>
                  )}

                  {issue && (
                    <div className="mt-3 rounded-xl bg-surface p-3 text-sm">
                      <p className="font-semibold">
                        {issue.statut === "resolu" ? FR.issueResolved : FR.issueOpen}
                      </p>
                      {issue.resolution && <p className="mt-1">« {issue.resolution} »</p>}
                    </div>
                  )}

                  {o.statut === "en_attente" &&
                    (cancelling === o.id ? (
                      <div className="mt-3 rounded-xl border border-line p-3">
                        <p className="text-sm">{FR.cancelOrderQuestion}</p>
                        <div className="mt-2 flex gap-2">
                          <button
                            type="button"
                            onClick={() => void cancel(o.id)}
                            disabled={busyId === o.id}
                            className="min-h-12 flex-1 rounded-full bg-red-700 font-semibold text-white disabled:opacity-50"
                          >
                            {FR.cancelOrderConfirm}
                          </button>
                          <button
                            type="button"
                            onClick={() => setCancelling(null)}
                            className="min-h-12 flex-1 rounded-full border border-line font-semibold"
                          >
                            {FR.keepOrder}
                          </button>
                        </div>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setCancelling(o.id)}
                        className="mt-3 min-h-12 w-full rounded-full border border-line font-semibold text-red-700"
                      >
                        {FR.cancelOrder}
                      </button>
                    ))}

                  {canReport &&
                    (reporting === o.id ? (
                      <IssueForm
                        orderId={o.id}
                        onDone={(text, ok) => {
                          setNotice({ id: o.id, text, ok });
                          if (ok) setReporting(null);
                          void load();
                        }}
                      />
                    ) : (
                      <div className="mt-3">
                        <button
                          type="button"
                          onClick={() => setReporting(o.id)}
                          className="min-h-12 w-full rounded-full border border-line font-semibold"
                        >
                          {FR.reportIssue}
                        </button>
                        <p className="mt-1 text-center text-xs text-muted">{FR.issueWindow}</p>
                      </div>
                    ))}

                  {o.statut === "livree" && o.product?.vendeur && (
                    <RatingForm orderId={o.id} vendeurId={o.product.user_id} onRated={load} />
                  )}
                </article>
              );
            })
          )}
        </main>
        <RoleNav />
      </div>
    </RequireAuth>
  );
}
