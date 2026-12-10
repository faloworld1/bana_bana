"use client";

import { useEffect, useState } from "react";
import RoleNav, { RoleHeader } from "@/components/RoleNav";
import RequireAuth from "@/components/RequireAuth";
import DeliveryCard from "@/components/delivery/DeliveryCard";
import { createClient } from "@/lib/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { Delivery } from "@/lib/types";
import { getAppMessages } from "@/lib/i18n";
import { useLocale } from "@/contexts/LocaleContext";

export default function HistoriquePage() {
  const { profile } = useAuth();
  const { locale } = useLocale();
  const messages = getAppMessages(locale);
  const [deliveries, setDeliveries] = useState<Delivery[]>([]);

  useEffect(() => {
    if (!profile) return;
    const load = async () => {
      const supabase = createClient();
      const { data } = await supabase
        .from("deliveries")
        .select(`
          *,
          order:orders(*, product:products(nom))
        `)
        .eq("livreur_id", profile.id)
        .in("statut", ["terminee", "annulee"])
        .order("date_livraison", { ascending: false });
      setDeliveries((data as Delivery[]) || []);
    };
    load();
  }, [profile]);

  return (
    <RequireAuth role="livreur">
      <div className="min-h-screen bg-gray-50 pb-20">
        <RoleHeader title={messages.navHistory} />
        <main className="max-w-lg mx-auto px-4 py-4 space-y-3">
          {deliveries.length === 0 ? (
            <p className="py-12 text-center text-lg text-gray-700">{messages.driverHistoryEmpty}</p>
          ) : (
            deliveries.map((d) => <DeliveryCard key={d.id} delivery={d} />)
          )}
        </main>
        <RoleNav />
      </div>
    </RequireAuth>
  );
}
