"use client";

import { useCallback, useEffect, useState } from "react";
import Image from "next/image";
import RequireAuth from "@/components/RequireAuth";
import { RoleHeader } from "@/components/RoleNav";
import { createClient } from "@/lib/supabase/client";
import { asDriverStatus, useIsStaff, type DriverStatus } from "@/lib/staff";
import { STAFF } from "@/lib/staffMessages";
import { telHref } from "@/lib/driverMissions";
import type { Product } from "@/lib/types";
import IssuesPanel from "@/components/staff/IssuesPanel";

type Tab = "drivers" | "products" | "orders";

const TAB_LABEL: Record<Tab, string> = {
  drivers: STAFF.tabDrivers,
  products: STAFF.tabProducts,
  orders: STAFF.tabOrders,
};

interface StaffDriver {
  user_id: string;
  nom: string;
  telephone: string | null;
  commune: string | null;
  inscrit_le: string;
  vehicule: string | null;
  capacite_kg: number | null;
  statut: DriverStatus;
  note: string | null;
  missions_terminees: number;
  missions_en_cours: number;
}

type ModeratedProduct = Product & {
  vendeur?: { nom: string } | null;
  moderation?: { motif: string } | { motif: string }[] | null;
};

const STATUS_LABEL: Record<DriverStatus, string> = {
  en_attente: STAFF.statusPending,
  valide: STAFF.statusValid,
  refuse: STAFF.statusRefused,
};
const STATUS_STYLE: Record<DriverStatus, string> = {
  en_attente: "bg-bana-gold/20 text-ink",
  valide: "bg-bana-green/10 text-bana-green-dark",
  refuse: "bg-red-50 text-red-700",
};

function hiddenReason(product: ModeratedProduct): string | null {
  const m = Array.isArray(product.moderation) ? product.moderation[0] : product.moderation;
  return m?.motif ?? null;
}

function formatDate(value: string): string {
  return new Date(value).toLocaleDateString("fr-FR", { day: "numeric", month: "short", year: "numeric" });
}

/** Champ motif + confirmation, pour un refus ou un masquage. */
function ReasonForm({
  label,
  confirm,
  busy,
  onConfirm,
  onCancel,
}: {
  label: string;
  confirm: string;
  busy: boolean;
  onConfirm: (reason: string) => void;
  onCancel: () => void;
}) {
  const [reason, setReason] = useState("");
  return (
    <div className="mt-3 space-y-2">
      <label className="block text-sm font-semibold">
        {label}
        <textarea
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          maxLength={300}
          rows={2}
          className="mt-1 w-full rounded-xl border border-line px-3 py-2 text-base font-normal"
        />
      </label>
      <div className="flex gap-2">
        <button
          type="button"
          disabled={busy || !reason.trim()}
          onClick={() => onConfirm(reason.trim())}
          className="min-h-12 flex-1 rounded-full bg-red-600 px-4 font-semibold text-white disabled:opacity-50"
        >
          {confirm}
        </button>
        <button
          type="button"
          onClick={onCancel}
          className="min-h-12 rounded-full border border-line px-4 font-semibold"
        >
          {STAFF.cancel}
        </button>
      </div>
    </div>
  );
}

function DriversPanel() {
  const [drivers, setDrivers] = useState<StaffDriver[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [refusing, setRefusing] = useState<string | null>(null);
  const [notice, setNotice] = useState("");

  const load = useCallback(async () => {
    const { data, error } = await createClient().rpc("staff_drivers");
    setFailed(!!error);
    if (!error) {
      setDrivers(
        ((data as StaffDriver[]) || []).map((d) => ({ ...d, statut: asDriverStatus(d.statut) }))
      );
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const decide = async (userId: string, decision: "valide" | "refuse", note?: string) => {
    setBusy(userId);
    setNotice("");
    const { data, error } = await createClient().rpc("staff_decide_driver", {
      p_user_id: userId,
      p_decision: decision,
      p_note: note ?? null,
    });
    setBusy(null);
    if (error) {
      setNotice(
        error.hint === "note_required"
          ? STAFF.noteRequired
          : error.hint === "self_decision"
            ? STAFF.selfDecision
            : STAFF.actionFailed
      );
      return;
    }
    setRefusing(null);
    if (typeof data === "number" && data > 0) setNotice(STAFF.released(data));
    await load();
  };

  // Livreur refusé qui a encore des livraisons en route : annulation et remboursement.
  const cancelMissions = async (userId: string) => {
    if (!window.confirm(STAFF.confirmCancelMissions)) return;
    setBusy(userId);
    setNotice("");
    const { data, error } = await createClient().rpc("staff_cancel_driver_missions", { p_user_id: userId });
    setBusy(null);
    if (error) {
      setNotice(error.hint === "refuse_first" ? STAFF.refuseFirst : STAFF.actionFailed);
      return;
    }
    setNotice(STAFF.cancelledMissions(typeof data === "number" ? data : 0));
    await load();
  };

  if (failed) return <LoadFailed onRetry={load} />;
  if (!drivers) return <p className="py-8 text-center text-muted">{STAFF.loading}</p>;

  return (
    <section className="space-y-3">
      <p className="text-sm text-muted">{STAFF.driversHelp}</p>
      {notice && (
        <p role="status" className="rounded-xl bg-surface px-4 py-3 font-semibold">
          {notice}
        </p>
      )}
      {drivers.length === 0 && <p className="py-8 text-center text-muted">{STAFF.driversEmpty}</p>}
      {drivers.map((d) => {
        const tel = telHref(d.telephone);
        return (
          <article key={d.user_id} className="rounded-2xl border border-line p-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h3 className="text-lg font-bold">{d.nom}</h3>
                <p className="text-sm text-muted">
                  {d.commune || "—"} · {STAFF.registered} {formatDate(d.inscrit_le)}
                </p>
              </div>
              <span className={`rounded-full px-3 py-1 text-sm font-semibold ${STATUS_STYLE[d.statut]}`}>
                {STATUS_LABEL[d.statut]}
              </span>
            </div>
            <p className="mt-2">
              {d.vehicule
                ? `${STAFF.vehicles[d.vehicule] ?? d.vehicule} · ${d.capacite_kg} kg`
                : STAFF.noVehicle}
            </p>
            <p className="text-sm text-muted">
              {d.missions_terminees} {STAFF.delivered} · {d.missions_en_cours} {STAFF.inProgress}
            </p>
            {d.note && <p className="mt-1 text-sm italic text-muted">« {d.note} »</p>}
            {d.statut === "refuse" && d.missions_en_cours > 0 && (
              <p className="mt-1 text-sm font-semibold text-red-700">{STAFF.stillDelivering}</p>
            )}
            <div className="mt-3 flex flex-wrap gap-2">
              {tel ? (
                <a href={tel} className="inline-flex min-h-12 items-center rounded-full border border-line px-4 font-semibold">
                  {d.telephone}
                </a>
              ) : (
                <span className="inline-flex min-h-12 items-center text-sm text-muted">{STAFF.noPhone}</span>
              )}
              {d.statut !== "valide" && (
                <button
                  type="button"
                  disabled={busy === d.user_id}
                  onClick={() => void decide(d.user_id, "valide")}
                  className="min-h-12 rounded-full bg-bana-green px-5 font-semibold text-white disabled:opacity-50"
                >
                  {STAFF.validate}
                </button>
              )}
              {d.statut === "refuse" && d.missions_en_cours > 0 && (
                <button
                  type="button"
                  disabled={busy === d.user_id}
                  onClick={() => void cancelMissions(d.user_id)}
                  className="min-h-12 rounded-full border border-line px-5 font-semibold text-red-700 disabled:opacity-50"
                >
                  {STAFF.cancelMissions}
                </button>
              )}
              {d.statut !== "refuse" && refusing !== d.user_id && (
                <button
                  type="button"
                  onClick={() => setRefusing(d.user_id)}
                  className="min-h-12 rounded-full border border-line px-5 font-semibold text-red-700"
                >
                  {STAFF.refuse}
                </button>
              )}
            </div>
            {refusing === d.user_id && (
              <ReasonForm
                label={STAFF.refuseReason}
                confirm={STAFF.confirmRefuse}
                busy={busy === d.user_id}
                onConfirm={(note) => void decide(d.user_id, "refuse", note)}
                onCancel={() => setRefusing(null)}
              />
            )}
          </article>
        );
      })}
    </section>
  );
}

function ProductsPanel() {
  const [products, setProducts] = useState<ModeratedProduct[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [hiding, setHiding] = useState<string | null>(null);
  const [notice, setNotice] = useState("");

  const load = useCallback(async () => {
    const { data, error } = await createClient()
      .from("products")
      .select("*, vendeur:users!products_user_id_fkey(nom), moderation:product_moderation(motif)")
      .order("created_at", { ascending: false })
      .limit(100);
    setFailed(!!error);
    if (!error) setProducts((data as ModeratedProduct[]) || []);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const setHidden = async (productId: string, hidden: boolean, reason?: string) => {
    setBusy(productId);
    setNotice("");
    const { error } = await createClient().rpc("staff_set_product_hidden", {
      p_product_id: productId,
      p_hidden: hidden,
      p_reason: reason ?? null,
    });
    setBusy(null);
    if (error) {
      setNotice(
        error.hint === "note_required"
          ? STAFF.noteRequired
          : error.hint === "self_decision"
            ? STAFF.selfDecision
            : STAFF.actionFailed
      );
      return;
    }
    setHiding(null);
    await load();
  };

  if (failed) return <LoadFailed onRetry={load} />;
  if (!products) return <p className="py-8 text-center text-muted">{STAFF.loading}</p>;

  return (
    <section className="space-y-3">
      <p className="text-sm text-muted">{STAFF.productsHelp}</p>
      {notice && (
        <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 font-semibold text-red-700">
          {notice}
        </p>
      )}
      {products.length === 0 && <p className="py-8 text-center text-muted">{STAFF.productsEmpty}</p>}
      {products.map((p) => {
        const reason = hiddenReason(p);
        return (
          <article key={p.id} className="flex gap-3 rounded-2xl border border-line p-3">
            <div className="relative h-20 w-20 shrink-0 overflow-hidden rounded-xl bg-surface">
              {p.photo_url && <Image src={p.photo_url} alt={p.nom} fill className="object-cover" sizes="80px" />}
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <h3 className="font-bold">{p.nom}</h3>
                {reason && (
                  <span className="rounded-full bg-red-50 px-3 py-1 text-sm font-semibold text-red-700">
                    {STAFF.hidden}
                  </span>
                )}
              </div>
              <p className="text-sm">
                {p.prix_kg.toLocaleString("fr-FR")} F/kg · {p.quantite} kg
              </p>
              <p className="text-sm text-muted">
                {STAFF.by} {p.vendeur?.nom ?? "—"} · {p.commune || p.localisation}
                {p.created_at ? ` · ${formatDate(p.created_at)}` : ""}
              </p>
              {reason && <p className="mt-1 text-sm italic text-muted">« {reason} »</p>}
              <div className="mt-2">
                {reason ? (
                  <button
                    type="button"
                    disabled={busy === p.id}
                    onClick={() => void setHidden(p.id, false)}
                    className="min-h-12 rounded-full border border-line px-5 font-semibold disabled:opacity-50"
                  >
                    {STAFF.unhide}
                  </button>
                ) : hiding === p.id ? (
                  <ReasonForm
                    label={STAFF.hideReason}
                    confirm={STAFF.confirmHide}
                    busy={busy === p.id}
                    onConfirm={(text) => void setHidden(p.id, true, text)}
                    onCancel={() => setHiding(null)}
                  />
                ) : (
                  <button
                    type="button"
                    onClick={() => setHiding(p.id)}
                    className="min-h-12 rounded-full border border-line px-5 font-semibold text-red-700"
                  >
                    {STAFF.hide}
                  </button>
                )}
              </div>
            </div>
          </article>
        );
      })}
    </section>
  );
}

function LoadFailed({ onRetry }: { onRetry: () => void }) {
  return (
    <div className="py-8 text-center">
      <p className="mb-3 font-semibold">{STAFF.loadFailed}</p>
      <button type="button" onClick={onRetry} className="min-h-12 rounded-full bg-ink px-6 font-semibold text-white">
        {STAFF.retry}
      </button>
    </div>
  );
}

export default function EquipePage() {
  const isStaff = useIsStaff();
  const [tab, setTab] = useState<Tab>("drivers");

  return (
    <RequireAuth>
      <div className="min-h-screen bg-white pb-12">
        <RoleHeader title={STAFF.title} wide>
          {isStaff && (
            <div role="tablist" className="flex gap-2">
              {(["drivers", "products", "orders"] as const).map((value) => (
                <button
                  key={value}
                  type="button"
                  role="tab"
                  aria-selected={tab === value}
                  onClick={() => setTab(value)}
                  className={`min-h-12 rounded-full px-5 font-semibold ${
                    tab === value ? "bg-ink text-white" : "border border-line"
                  }`}
                >
                  {TAB_LABEL[value]}
                </button>
              ))}
            </div>
          )}
        </RoleHeader>
        <main className="mx-auto max-w-3xl px-4 py-4">
          {isStaff === null && <p className="py-8 text-center text-muted">{STAFF.loading}</p>}
          {isStaff === false && (
            <div className="py-12 text-center">
              <p className="text-lg font-semibold">{STAFF.denied}</p>
              <p className="mt-2 text-sm text-muted">{STAFF.deniedHelp}</p>
            </div>
          )}
          {isStaff && tab === "drivers" && <DriversPanel />}
          {isStaff && tab === "products" && <ProductsPanel />}
          {isStaff && tab === "orders" && <IssuesPanel />}
        </main>
      </div>
    </RequireAuth>
  );
}
