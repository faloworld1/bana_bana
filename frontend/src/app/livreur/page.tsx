"use client";

import { useEffect, useState } from "react";
import RoleNav, { RoleHeader } from "@/components/RoleNav";
import RequireAuth from "@/components/RequireAuth";
import DeliveryCard from "@/components/delivery/DeliveryCard";
import { createClient } from "@/lib/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { Delivery } from "@/lib/types";
import { FR } from "@/lib/i18n";

export default function LivreurPage() {
  const { profile } = useAuth();
  const [deliveries, setDeliveries] = useState<Delivery[]>([]);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    const supabase = createClient();
    const { data } = await supabase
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
    setDeliveries((data as Delivery[]) || []);
    setLoading(false);
  };

  useEffect(() => {
    load();
  }, []);

  const accept = async (id: string) => {
    if (!profile) return;
    const supabase = createClient();
    await supabase
      .from("deliveries")
      .update({
        livreur_id: profile.id,
        statut: "acceptee",
        date_acceptation: new Date().toISOString(),
      })
      .eq("id", id)
      .eq("statut", "disponible");
    load();
  };

  const start = async (id: string) => {
    const supabase = createClient();
    await supabase.from("deliveries").update({ statut: "en_cours" }).eq("id", id);
    load();
  };

  const complete = async (id: string) => {
    const supabase = createClient();
    await supabase.from("deliveries").update({ statut: "terminee" }).eq("id", id);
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
                onComplete={() => complete(d.id)}
              />
            ))
          )}
        </main>
        <RoleNav />
      </div>
    </RequireAuth>
  );
}
