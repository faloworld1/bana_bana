"use client";

import { useEffect, useState, type ReactNode } from "react";
import ProductCard, { ProductCardSkeleton } from "@/components/buyer/ProductCard";
import Icon from "@/components/ui/Icon";
import { PRODUCT_CATEGORIES, REGIONS_SENEGAL } from "@/lib/constants";
import { createClient } from "@/lib/supabase/client";
import { useLocale } from "@/contexts/LocaleContext";
import { fillMessage, getAppMessages } from "@/lib/i18n";
import type { Product } from "@/lib/types";

type Sort = "recent" | "price_asc" | "price_desc";

const PRODUCT_SELECT = "*, vendeur:users!products_user_id_fkey(id, nom, note_moyenne)";

export interface CatalogFilters {
  q: string;
  categorie: string;
  commune: string;
  prixMax: string;
  sort: Sort;
}

export const EMPTY_FILTERS: CatalogFilters = { q: "", categorie: "", commune: "", prixMax: "", sort: "recent" };

const SORTS: { value: Sort; label: "sortRecent" | "sortPriceAsc" | "sortPriceDesc" }[] = [
  { value: "recent", label: "sortRecent" },
  { value: "price_asc", label: "sortPriceAsc" },
  { value: "price_desc", label: "sortPriceDesc" },
];

const PRICE_STEPS = [250, 500, 1000, 2000, 5000];

/** Textes du catalogue dans la langue choisie (l'accueil est public et bilingue). */
function useMessages() {
  const { locale } = useLocale();
  return { locale, messages: getAppMessages(locale) };
}

/** Nombre d'annonces affichées, au singulier ou au pluriel. */
export function useCatalogCount(count: number) {
  const { messages } = useMessages();
  return fillMessage(count > 1 ? messages.catalogCountMany : messages.catalogCountOne, { n: count });
}

/** Champ de recherche plein largeur (en-tête du catalogue). */
export function SearchField({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const { messages } = useMessages();
  return (
    <label className="flex min-h-12 items-center gap-2 rounded-full border border-line bg-surface px-4 focus-within:border-bana-green focus-within:bg-white">
      <Icon name="search" size={20} className="shrink-0 text-muted" />
      <span className="sr-only">{messages.searchLabel}</span>
      <input
        type="search"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={messages.searchPlaceholder}
        className="w-full bg-transparent text-base outline-none placeholder:text-muted"
        enterKeyHint="search"
      />
      {value && (
        <button type="button" onClick={() => onChange("")} aria-label={messages.searchClear} className="-mr-3 flex h-12 w-12 shrink-0 items-center justify-center text-muted">
          <Icon name="close" size={18} />
        </button>
      )}
    </label>
  );
}

/** Pastilles de catégories qui défilent horizontalement. */
export function CategoryChips({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const { locale, messages } = useMessages();
  const chip = (id: string, label: string) => (
    <button
      key={id || "all"}
      type="button"
      onClick={() => onChange(id)}
      aria-pressed={value === id}
      className={`min-h-12 shrink-0 rounded-full border px-4 text-sm font-semibold transition-colors ${
        value === id ? "border-ink bg-ink text-white" : "border-line bg-white text-ink hover:border-ink/40"
      }`}
    >
      {label}
    </button>
  );
  return (
    <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4">
      {chip("", messages.categoryAll)}
      {PRODUCT_CATEGORIES.map((category) => chip(category.id, locale === "wo" ? category.labelWolof : category.label))}
    </div>
  );
}

function SelectPill({
  label,
  value,
  onChange,
  children,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  children: ReactNode;
}) {
  return (
    <label className="relative shrink-0">
      <span className="sr-only">{label}</span>
      <select
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className={`min-h-12 appearance-none rounded-full border py-0 pl-4 pr-9 text-sm font-semibold ${
          value ? "border-bana-green bg-bana-green/5 text-bana-green" : "border-line bg-white text-ink"
        }`}
      >
        {children}
      </select>
      <Icon name="chevronDown" size={16} className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-muted" />
    </label>
  );
}

/** Tri, région et prix maximum, sur une ligne qui défile. */
export function FilterBar({ filters, onChange }: { filters: CatalogFilters; onChange: (next: CatalogFilters) => void }) {
  const { messages } = useMessages();
  return (
    <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4">
      <SelectPill label={messages.sortLabel} value={filters.sort === "recent" ? "" : filters.sort} onChange={(sort) => onChange({ ...filters, sort: (sort || "recent") as Sort })}>
        {SORTS.map((sort) => (
          <option key={sort.value} value={sort.value === "recent" ? "" : sort.value}>
            {messages[sort.label]}
          </option>
        ))}
      </SelectPill>
      <SelectPill label={messages.regionLabel} value={filters.commune} onChange={(commune) => onChange({ ...filters, commune })}>
        <option value="">{messages.regionAll}</option>
        {REGIONS_SENEGAL.map((region) => (
          <option key={region} value={region}>
            {region}
          </option>
        ))}
      </SelectPill>
      <SelectPill label={messages.priceMaxLabel} value={filters.prixMax} onChange={(prixMax) => onChange({ ...filters, prixMax })}>
        <option value="">{messages.priceMaxAny}</option>
        {PRICE_STEPS.map((price) => (
          <option key={price} value={String(price)}>
            {fillMessage(messages.priceMaxOption, { prix: price.toLocaleString("fr-FR") })}
          </option>
        ))}
      </SelectPill>
    </div>
  );
}

/** Charge les annonces disponibles selon les filtres (recherche regroupée pour ne pas interroger à chaque lettre). */
export function useCatalog(filters: CatalogFilters, limit = 60) {
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    const timer = setTimeout(async () => {
      setLoading(true);
      const run = (select: string) => {
        let query = createClient().from("products").select(select).eq("statut", "disponible").limit(limit);
        const q = filters.q.trim();
        if (q) query = query.ilike("nom", `%${q.replace(/[%_]/g, "")}%`);
        if (filters.categorie) query = query.eq("categorie", filters.categorie);
        if (filters.commune) query = query.eq("commune", filters.commune);
        if (filters.prixMax) query = query.lte("prix_kg", Number(filters.prixMax));
        return filters.sort === "recent"
          ? query.order("created_at", { ascending: false })
          : query.order("prix_kg", { ascending: filters.sort === "price_asc" });
      };
      // Vendeur et note si la base les expose ; sinon les annonces seules plutôt qu'une page vide.
      let { data, error } = await run(PRODUCT_SELECT);
      if (error) ({ data, error } = await run("*"));
      if (!active) return;
      setFailed(Boolean(error));
      setProducts((data as unknown as Product[]) || []);
      setLoading(false);
    }, filters.q ? 300 : 0);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [filters, limit]);

  return { products, loading, failed };
}

/** Grille d'annonces : 2 colonnes sur téléphone, jusqu'à 5 sur grand écran. */
export function ProductGrid({
  products,
  loading,
  failed,
  onReset,
}: {
  products: Product[];
  loading: boolean;
  failed: boolean;
  onReset?: () => void;
}) {
  const { messages } = useMessages();
  if (loading && products.length === 0) {
    return (
      <div className="grid grid-cols-2 gap-x-3 gap-y-6 sm:grid-cols-3 lg:grid-cols-5">
        {Array.from({ length: 6 }, (_, index) => (
          <ProductCardSkeleton key={index} />
        ))}
      </div>
    );
  }
  if (failed) {
    return <p className="py-12 text-center text-muted">{messages.catalogLoadFailed}</p>;
  }
  if (products.length === 0) {
    return (
      <div className="py-12 text-center">
        <p className="font-semibold">{onReset ? messages.catalogNoMatch : messages.catalogEmpty}</p>
        {onReset && (
          <button type="button" onClick={onReset} className="mt-3 min-h-12 rounded-full border border-ink px-5 text-sm font-semibold">
            {messages.catalogReset}
          </button>
        )}
      </div>
    );
  }
  return (
    <div className={`grid grid-cols-2 gap-x-3 gap-y-6 sm:grid-cols-3 lg:grid-cols-5 ${loading ? "opacity-60" : ""}`}>
      {products.map((product) => (
        <ProductCard key={product.id} product={product} />
      ))}
    </div>
  );
}
