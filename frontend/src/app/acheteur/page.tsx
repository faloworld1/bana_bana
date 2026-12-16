"use client";

import { useState } from "react";
import RoleNav, { RoleHeader } from "@/components/RoleNav";
import RequireAuth from "@/components/RequireAuth";
import {
  CategoryChips,
  EMPTY_FILTERS,
  FilterBar,
  ProductGrid,
  SearchField,
  useCatalog,
  useCatalogCount,
  type CatalogFilters,
} from "@/components/buyer/Catalog";
import { FR } from "@/lib/i18n";

export default function AcheteurPage() {
  const [filters, setFilters] = useState<CatalogFilters>(EMPTY_FILTERS);
  const { products, loading, failed } = useCatalog(filters);
  const filtered = JSON.stringify(filters) !== JSON.stringify(EMPTY_FILTERS);
  const count = useCatalogCount(products.length);

  return (
    <RequireAuth role="acheteur">
      <div className="min-h-screen bg-white pb-24">
        <RoleHeader title={FR.catalog} wide>
          <SearchField value={filters.q} onChange={(q) => setFilters({ ...filters, q })} />
        </RoleHeader>
        <main className="mx-auto max-w-6xl space-y-4 px-4 py-4">
          <CategoryChips value={filters.categorie} onChange={(categorie) => setFilters({ ...filters, categorie })} />
          <FilterBar filters={filters} onChange={setFilters} />
          {!loading && !failed && (
            <p className="text-sm text-muted">{count}</p>
          )}
          <ProductGrid
            products={products}
            loading={loading}
            failed={failed}
            onReset={filtered ? () => setFilters(EMPTY_FILTERS) : undefined}
          />
        </main>
        <RoleNav />
      </div>
    </RequireAuth>
  );
}
