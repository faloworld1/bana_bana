"use client";

import { useEffect, useState } from "react";
import RoleNav, { RoleHeader } from "@/components/RoleNav";
import RequireAuth from "@/components/RequireAuth";
import DeliveryCard from "@/components/delivery/DeliveryCard";
import { createClient } from "@/lib/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { Delivery } from "@/lib/types";
import { FR } from "@/lib/i18n";
import WalletSummary from "@/components/WalletSummary";

export default function LivreurPage() {
  const { profile } = useAuth();
  const [deliveries, setDeliveries] = useState<Delivery[]>([]);
  const [loading, setLoading] = useState(true);
  const [actionError, setActionError] = useState("");

  const load = async () => {
    const supabase = createClient();
    const { data, error } = await supabase
      .from("deliveries")
      .select(`
        *,
        order:orders(
          *,
          product:products(nom, localisation, commune)
        )
      `)
      .in("statut", ["disponible", "acceptee", "en_cours"])
      .order("created_at", { ascending: false });
    if (error) {
      setActionError(error.message);
      setLoading(false);
      return;
    }
    setDeliveries((data as Delivery[]) || []);
    setLoading(false);
  };

  useEffect(() => {
    load();
  }, []);

  const accept = async (id: string) => {
    const supabase = createClient();
    const { error } = await supabase.rpc("accept_delivery", {
      p_delivery_id: id,
    });
    if (error) {
      setActionError(error.message);
      return;
    }
    setActionError("");
    load();
  };

  const start = async (id: string) => {
    const supabase = createClient();
    const { error } = await supabase.rpc("advance_delivery", {
      p_delivery_id: id,
      p_next_status: "en_cours",
    });
    if (error) {
      setActionError(error.message);
      return;
    }
    setActionError("");
    load();
  };

  const complete = async (id: string, code: string) => {
    const supabase = createClient();
    const { data, error } = await supabase.rpc("advance_delivery", {
      p_delivery_id: id,
      p_next_status: "terminee",
      p_code: code,
    });
    if (error) {
      setActionError(error.message);
      return;
    }
    if (data === "invalid_code") {
      setActionError(FR.deliveryCodeInvalid);
      return;
    }
    if (data === "blocked") {
      setActionError(FR.deliveryCodeBlocked);
      return;
    }
    setActionError("");
    load();
  };

  const mine = deliveries.filter(
    (d) => d.livreur_id === profile?.id || d.statut === "disponible"
  );

  return (
    <RequireAuth role="livreur">
      <div className="min-h-screen bg-gray-50 pb-20">
        <RoleHeader title={FR.availableMissions} />
        <main className="max-w-lg mx-auto px-4 py-4 space-y-3">
          <WalletSummary compact />
          {actionError && (
            <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
              {actionError}
            </p>
          )}
          {loading ? (
            <p className="text-center py-8 animate-pulse">Chargement...</p>
          ) : mine.length === 0 ? (
            <p className="text-center py-12 text-gray-500">Aucune mission disponible</p>
          ) : (
            mine.map((d) => (
              <DeliveryCard
                key={d.id}
                delivery={d}
                showActions
                onAccept={() => accept(d.id)}
                onStart={() => start(d.id)}
                onComplete={(code) => complete(d.id, code)}
              />
            ))
          )}
        </main>
        <RoleNav />
      </div>
    </RequireAuth>
  );
}
