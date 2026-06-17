"use client";

import { useEffect, useState } from "react";
import RoleNav, { RoleHeader } from "@/components/RoleNav";
import RequireAuth from "@/components/RequireAuth";
import ProductCard, { ProductFilters } from "@/components/buyer/ProductCard";
import { createClient } from "@/lib/supabase/client";
import { Product } from "@/lib/types";
import { FR } from "@/lib/i18n";

export default function AcheteurPage() {
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [filters, setFilters] = useState({
    categorie: "",
    commune: "",
    prixMax: "",
  });

  const load = async () => {
    setLoading(true);
    const supabase = createClient();
    let query = supabase
      .from("products")
      .select("*, vendeur:users!products_user_id_fkey(id, nom, note_moyenne)")
      .eq("statut", "disponible")
      .order("created_at", { ascending: false });

    if (filters.categorie) query = query.eq("categorie", filters.categorie);
    if (filters.commune) query = query.eq("commune", filters.commune);
    if (filters.prixMax) query = query.lte("prix_kg", parseFloat(filters.prixMax));

    const { data } = await query;
    setProducts((data as Product[]) || []);
    setLoading(false);
  };

  useEffect(() => {
    load();
  }, [filters]);

  return (
    <RequireAuth role="acheteur">
      <div className="min-h-screen bg-gray-50 pb-20">
        <RoleHeader title={FR.catalog} />
        <main className="max-w-lg mx-auto px-4 py-4">
          <ProductFilters filters={filters} onChange={setFilters} />
          {loading ? (
            <p className="text-center py-8 animate-pulse">Chargement...</p>
          ) : products.length === 0 ? (
            <p className="text-center py-12 text-gray-500">Aucun produit disponible</p>
          ) : (
            <div className="grid grid-cols-2 gap-3">
              {products.map((p) => (
                <ProductCard key={p.id} product={p} />
              ))}
            </div>
          )}
        </main>
        <RoleNav />
      </div>
    </RequireAuth>
  );
}
