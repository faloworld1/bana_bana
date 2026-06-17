"use client";

import { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { PRODUCT_CATEGORIES, REGIONS_SENEGAL } from "@/lib/constants";
import { Product } from "@/lib/types";
import { FR } from "@/lib/i18n";

export default function ProductCard({ product }: { product: Product }) {
  return (
    <Link
      href={`/acheteur/produit/${product.id}`}
      className="bg-white rounded-2xl shadow-sm overflow-hidden active:scale-[0.98] transition-transform"
    >
      <div className="relative aspect-[4/3] bg-gray-100">
        {product.photo_url ? (
          <Image src={product.photo_url} alt={product.nom} fill className="object-cover" />
        ) : (
          <div className="flex items-center justify-center h-full text-4xl">🌿</div>
        )}
        <span className="absolute top-2 right-2 bg-bana-green text-white text-xs px-2 py-1 rounded-full">
          {product.categorie}
        </span>
      </div>
      <div className="p-3">
        <h3 className="font-bold">{product.nom}</h3>
        <p className="text-bana-green font-semibold">{product.prix_kg} CFA/kg</p>
        <p className="text-xs text-gray-500">
          {product.commune} · {product.quantite} kg {FR.stock.toLowerCase()}
        </p>
        {product.vendeur && (
          <p className="text-xs text-gray-400 mt-1">
            ⭐ {product.vendeur.note_moyenne || "—"} · {product.vendeur.nom}
          </p>
        )}
      </div>
    </Link>
  );
}

export function ProductFilters({
  filters,
  onChange,
}: {
  filters: { categorie: string; commune: string; prixMax: string };
  onChange: (f: typeof filters) => void;
}) {
  const [open, setOpen] = useState(false);

  return (
    <div className="mb-4">
      <button
        onClick={() => setOpen(!open)}
        className="w-full flex items-center justify-between bg-white px-4 py-3 rounded-xl shadow-sm"
      >
        <span className="font-medium">🔍 {FR.filters}</span>
        <span>{open ? "▲" : "▼"}</span>
      </button>
      {open && (
        <div className="mt-2 bg-white p-4 rounded-xl shadow-sm space-y-3">
          <select
            value={filters.categorie}
            onChange={(e) => onChange({ ...filters, categorie: e.target.value })}
            className="w-full px-3 py-2 rounded-lg border"
          >
            <option value="">{FR.allCategories}</option>
            {PRODUCT_CATEGORIES.map((c) => (
              <option key={c.id} value={c.id}>{c.label}</option>
            ))}
          </select>
          <select
            value={filters.commune}
            onChange={(e) => onChange({ ...filters, commune: e.target.value })}
            className="w-full px-3 py-2 rounded-lg border"
          >
            <option value="">{FR.allRegions}</option>
            {REGIONS_SENEGAL.map((r) => (
              <option key={r} value={r}>{r}</option>
            ))}
          </select>
          <input
            type="number"
            placeholder={FR.priceRange}
            value={filters.prixMax}
            onChange={(e) => onChange({ ...filters, prixMax: e.target.value })}
            className="w-full px-3 py-2 rounded-lg border"
          />
        </div>
      )}
    </div>
  );
}
