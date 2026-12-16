"use client";

import { useCallback, useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { telHref } from "@/lib/driverMissions";
import { STAFF } from "@/lib/staffMessages";

interface StaffIssue {
  order_id: string;
  motif: string;
  description: string | null;
  statut: "ouvert" | "resolu";
  resolution: string | null;
  created_at: string;
  resolu_le: string | null;
  produit: string | null;
  quantite: number;
  prix_total: number;
  acheteur_nom: string | null;
  acheteur_telephone: string | null;
  agriculteur_nom: string | null;
  agriculteur_telephone: string | null;
  livreur_nom: string | null;
  livreur_telephone: string | null;
}

function Contact({ role, name, phone }: { role: string; name: string | null; phone: string | null }) {
  const tel = telHref(phone);
  return (
    <li className="flex flex-wrap items-center justify-between gap-2">
      <span>
        <span className="text-muted">{role} : </span>
        {name ?? "—"}
      </span>
      {tel ? (
        <a href={tel} className="inline-flex min-h-12 items-center rounded-full border border-line px-4 font-semibold">
          {phone}
        </a>
      ) : (
        <span className="text-sm text-muted">{STAFF.noPhone}</span>
      )}
    </li>
  );
}

/** Commandes : problèmes signalés après livraison, et nettoyage des commandes en souffrance. */
export default function IssuesPanel() {
  const [issues, setIssues] = useState<StaffIssue[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [resolving, setResolving] = useState<string | null>(null);
  const [resolution, setResolution] = useState("");

  const load = useCallback(async () => {
    const { data, error } = await createClient().rpc("staff_issues");
    setFailed(!!error);
    if (!error) setIssues((data as StaffIssue[]) || []);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const resolve = async (orderId: string) => {
    if (!resolution.trim()) {
      setNotice(STAFF.noteRequired);
      return;
    }
    setBusy(orderId);
    setNotice("");
    const { error } = await createClient().rpc("staff_resolve_issue", {
      p_order_id: orderId,
      p_resolution: resolution.trim(),
    });
    setBusy(null);
    if (error) {
      setNotice(
        error.hint === "self_decision"
          ? STAFF.selfIssue
          : error.hint === "issue_not_found"
            ? STAFF.issueAlreadyResolved
            : STAFF.actionFailed
      );
      if (error.hint === "issue_not_found") await load();
      return;
    }
    setResolving(null);
    setResolution("");
    await load();
  };

  const expire = async () => {
    setBusy("expire");
    setNotice("");
    const { data, error } = await createClient().rpc("staff_expire_stale_orders");
    setBusy(null);
    if (error) {
      setNotice(STAFF.actionFailed);
      return;
    }
    const r = (data ?? {}) as { sans_reponse?: number; sans_livreur?: number };
    setNotice(STAFF.expired(r.sans_reponse ?? 0, r.sans_livreur ?? 0));
  };

  if (failed) {
    return (
      <div role="alert" className="py-8 text-center">
        <p>{STAFF.loadFailed}</p>
        <button
          type="button"
          onClick={() => void load()}
          className="mt-3 min-h-12 rounded-full bg-bana-green px-6 font-semibold text-white"
        >
          {STAFF.retry}
        </button>
      </div>
    );
  }
  if (!issues) return <p className="py-8 text-center text-muted">{STAFF.loading}</p>;

  const open = issues.filter((i) => i.statut === "ouvert");
  const closed = issues.filter((i) => i.statut === "resolu");

  return (
    <section className="space-y-4">
      <div className="rounded-2xl bg-surface p-4">
        <p className="text-sm text-muted">{STAFF.expireHelp}</p>
        <button
          type="button"
          onClick={() => void expire()}
          disabled={busy === "expire"}
          className="mt-3 min-h-12 rounded-full border border-line bg-white px-5 font-semibold disabled:opacity-50"
        >
          {STAFF.expireNow}
        </button>
      </div>
      {notice && (
        <p role="status" className="rounded-xl bg-surface px-4 py-3 font-semibold">
          {notice}
        </p>
      )}
      <h2 className="text-lg font-bold">{STAFF.issuesOpen(open.length)}</h2>
      {open.length === 0 && <p className="text-muted">{STAFF.issuesEmpty}</p>}
      {[...open, ...closed].map((i) => (
        <article key={i.order_id} className="rounded-2xl border border-line p-4">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h3 className="text-lg font-bold">
                {STAFF.issueReasons[i.motif] ?? i.motif} · {i.produit ?? "—"}
              </h3>
              <p className="text-sm text-muted">
                {i.quantite} kg · {Number(i.prix_total).toLocaleString("fr-FR")} F CFA ·{" "}
                {new Date(i.created_at).toLocaleString("fr-FR", { dateStyle: "short", timeStyle: "short" })}
              </p>
            </div>
            <span
              className={`rounded-full px-3 py-1 text-sm font-semibold ${
                i.statut === "ouvert" ? "bg-bana-gold/20 text-ink" : "bg-bana-green/10 text-bana-green-dark"
              }`}
            >
              {i.statut === "ouvert" ? STAFF.issueOpenLabel : STAFF.issueResolvedLabel}
            </span>
          </div>
          {i.description && <p className="mt-2">« {i.description} »</p>}
          <ul className="mt-3 space-y-2">
            <Contact role={STAFF.buyer} name={i.acheteur_nom} phone={i.acheteur_telephone} />
            <Contact role={STAFF.farmer} name={i.agriculteur_nom} phone={i.agriculteur_telephone} />
            <Contact role={STAFF.driver} name={i.livreur_nom} phone={i.livreur_telephone} />
          </ul>
          {i.resolution && <p className="mt-3 text-sm italic text-muted">« {i.resolution} »</p>}
          {i.statut === "ouvert" &&
            (resolving === i.order_id ? (
              <div className="mt-3 space-y-2">
                <label className="block text-sm">
                  <span className="mb-1 block text-muted">{STAFF.resolutionLabel}</span>
                  <textarea
                    value={resolution}
                    onChange={(e) => setResolution(e.target.value)}
                    maxLength={1000}
                    rows={3}
                    className="w-full rounded-xl border border-line px-3 py-2 outline-none focus:border-bana-green"
                  />
                </label>
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={busy === i.order_id}
                    onClick={() => void resolve(i.order_id)}
                    className="min-h-12 flex-1 rounded-full bg-bana-green font-semibold text-white disabled:opacity-50"
                  >
                    {STAFF.confirmResolve}
                  </button>
                  <button
                    type="button"
                    onClick={() => setResolving(null)}
                    className="min-h-12 flex-1 rounded-full border border-line font-semibold"
                  >
                    {STAFF.cancel}
                  </button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setResolving(i.order_id);
                  setResolution("");
                }}
                className="mt-3 min-h-12 rounded-full bg-bana-green px-5 font-semibold text-white"
              >
                {STAFF.resolve}
              </button>
            ))}
        </article>
      ))}
    </section>
  );
}
