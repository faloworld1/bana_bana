"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import { createClient } from "@/lib/supabase/client";
import { Product } from "@/lib/types";
import { WOLOF } from "@/lib/i18n";
import { useAuth } from "@/contexts/AuthContext";

export default function FarmerProductList() {
  const { profile } = useAuth();
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    if (!profile) return;
    const supabase = createClient();
    const { data } = await supabase
      .from("products")
      .select("*")
      .eq("user_id", profile.id)
      .order("created_at", { ascending: false });
    setProducts((data as Product[]) || []);
    setLoading(false);
  };

  useEffect(() => {
    load();
  }, [profile]);

  const toggleStatus = async (p: Product) => {
    const supabase = createClient();
    const newStatus = p.statut === "disponible" ? "epuise" : "disponible";
    await supabase.from("products").update({ statut: newStatus }).eq("id", p.id);
    load();
  };

  if (loading) return <p className="text-center py-8 animate-pulse">{WOLOF.loading}</p>;

  if (products.length === 0) {
    return (
      <div className="text-center py-12">
        <span className="text-5xl">🌱</span>
        <p className="mt-4 text-gray-600">Amul mbay — Pas encore de produits</p>
      </div>
    );
  }

  return (
    <div className="space-y-3 pb-24">
      {products.map((p) => (
        <div key={p.id} className="bg-white rounded-2xl shadow-sm overflow-hidden flex">
          {p.photo_url && (
            <div className="relative w-24 h-24 flex-shrink-0">
              <Image src={p.photo_url} alt={p.nom} fill className="object-cover" />
            </div>
          )}
          <div className="flex-1 p-3">
            <h3 className="font-bold text-lg">{p.nom}</h3>
            <p className="text-bana-green font-semibold">
              {p.prix_kg} CFA/kg · {p.quantite} kg
            </p>
            <p className="text-xs text-gray-500">{p.commune || p.localisation}</p>
            <button
              onClick={() => toggleStatus(p)}
              className={`mt-2 text-xs px-3 py-1 rounded-full font-medium ${
                p.statut === "disponible"
                  ? "bg-green-100 text-green-700"
                  : "bg-gray-100 text-gray-600"
              }`}
            >
              {p.statut === "disponible" ? WOLOF.available : WOLOF.soldOut}
            </button>
          </div>
        </div>
      ))}
    </div>
  );
}
