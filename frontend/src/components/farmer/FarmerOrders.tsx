"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { Order } from "@/lib/types";

export default function FarmerOrders() {
  const { profile } = useAuth();
  const [orders, setOrders] = useState<Order[]>([]);

  const load = async () => {
    if (!profile) return;
    const supabase = createClient();
    const { data: products } = await supabase
      .from("products")
      .select("id")
      .eq("user_id", profile.id);
    if (!products?.length) return;

    const ids = products.map((p) => p.id);
    const { data } = await supabase
      .from("orders")
      .select("*, product:products(nom), acheteur:users!orders_acheteur_id_fkey(nom, telephone)")
      .in("product_id", ids)
      .order("created_at", { ascending: false });
    setOrders((data as Order[]) || []);
  };

  useEffect(() => {
    load();
  }, [profile]);

  const confirm = async (id: string) => {
    const supabase = createClient();
    await supabase.from("orders").update({ statut: "confirmee" }).eq("id", id);
    load();
  };

  const pending = orders.filter((o) => o.statut === "en_attente");
  if (pending.length === 0) return null;

  return (
    <div className="mb-6">
      <h2 className="text-lg font-bold mb-3">📦 Commandes yëg</h2>
      <div className="space-y-2">
        {pending.map((o) => (
          <div key={o.id} className="bg-white rounded-xl p-3 shadow-sm">
            <p className="font-semibold">{o.product?.nom}</p>
            <p className="text-sm text-gray-600">
              {o.quantite} kg · {o.prix_total} CFA
            </p>
            <p className="text-xs text-gray-400">
              {(o as Order & { acheteur?: { nom: string } }).acheteur?.nom}
            </p>
            <button
              onClick={() => confirm(o.id)}
              className="mt-2 w-full bg-bana-green text-white py-2 rounded-lg text-sm font-semibold"
            >
              ✓ Dëggël
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
