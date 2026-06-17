"use client";

import { useEffect, useState } from "react";
import RoleNav, { RoleHeader } from "@/components/RoleNav";
import RequireAuth from "@/components/RequireAuth";
import RatingForm from "@/components/buyer/RatingForm";
import { createClient } from "@/lib/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { Order } from "@/lib/types";
import { FR } from "@/lib/i18n";

const STATUS: Record<string, string> = {
  en_attente: FR.pending,
  confirmee: FR.confirmed,
  en_livraison: FR.inDelivery,
  livree: FR.delivered,
  annulee: FR.cancelled,
};

export default function CommandesPage() {
  const { profile } = useAuth();
  const [orders, setOrders] = useState<Order[]>([]);

  const load = async () => {
    if (!profile) return;
    const supabase = createClient();
    const { data } = await supabase
      .from("orders")
      .select("*, product:products(*, vendeur:users!products_user_id_fkey(id, nom))")
      .eq("acheteur_id", profile.id)
      .order("created_at", { ascending: false });
    setOrders((data as Order[]) || []);
  };

  useEffect(() => {
    load();
  }, [profile]);

  return (
    <RequireAuth role="acheteur">
      <div className="min-h-screen bg-gray-50 pb-20">
        <RoleHeader title={FR.myOrders} />
        <main className="max-w-lg mx-auto px-4 py-4 space-y-3">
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
                  {o.quantite} kg · {o.prix_total} CFA
                </p>
                <p className="text-xs text-gray-400">
                  Vendeur : {o.product?.vendeur?.nom}
                </p>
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
