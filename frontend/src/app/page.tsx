"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import Header from "@/components/Header";
import { useLocale } from "@/contexts/LocaleContext";
import { getAppMessages } from "@/lib/i18n";
import { useAuth } from "@/contexts/AuthContext";
import { APP_NAME } from "@/lib/constants";
import Icon from "@/components/ui/Icon";
import {
  CategoryChips,
  EMPTY_FILTERS,
  ProductGrid,
  SearchField,
  useCatalog,
  type CatalogFilters,
} from "@/components/buyer/Catalog";

export default function HomePage() {
  const { user, profile, loading } = useAuth();
  const { locale } = useLocale();
  const messages = getAppMessages(locale);
  const router = useRouter();
  const [filters, setFilters] = useState<CatalogFilters>(EMPTY_FILTERS);
  const catalog = useCatalog(filters, 15);

  useEffect(() => {
    if (!loading && user && profile) router.replace(`/${profile.role}`);
  }, [user, profile, loading, router]);

  const search = <SearchField value={filters.q} onChange={(q) => setFilters({ ...filters, q })} />;

  return (
    <div className="flex min-h-screen flex-col bg-white">
      <Header
        actions={
          <Link
            href="/auth/login"
            className="hidden min-h-12 items-center gap-2 rounded-full px-3 text-sm font-semibold hover:bg-surface sm:flex"
          >
            <Icon name="user" size={20} />
            {messages.homeSignIn}
          </Link>
        }
      >
        {search}
      </Header>

      <main className="mx-auto w-full max-w-6xl flex-1 px-4">
        {/* Vendre : l'action principale d'un agriculteur, en tête, en grand et sans avoir à lire beaucoup. */}
        <section className="mt-4 overflow-hidden rounded-2xl bg-bana-green text-white">
          <Link href="/auth/register?role=agriculteur" className="flex items-center gap-4 p-5 sm:p-7">
            <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-white/15 sm:h-20 sm:w-20">
              <Icon name="camera" size={36} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-semibold text-white">{messages.homeSellTitle}</span>
              <span className="block text-[1.45rem] font-extrabold leading-tight sm:text-3xl">{messages.homeSellCta}</span>
              <span className="mt-1 block text-[0.95rem] text-white">{messages.homeSellText}</span>
            </span>
            <Icon name="plus" size={28} className="hidden shrink-0 sm:block" />
          </Link>
        </section>

        <section className="mt-8" aria-labelledby="latest-title">
          <h1 className="text-[1.5rem] font-extrabold leading-tight tracking-tight sm:text-[1.9rem]">
            {messages.homeHeadline}
          </h1>
          <div className="mt-4 md:hidden">{search}</div>
          <div className="mt-4">
            <CategoryChips value={filters.categorie} onChange={(categorie) => setFilters({ ...filters, categorie })} />
          </div>
          <h2 id="latest-title" className="mb-3 mt-6 text-lg font-bold">
            {messages.homeLatest}
          </h2>
          <ProductGrid
            products={catalog.products}
            loading={catalog.loading}
            failed={catalog.failed}
            onReset={JSON.stringify(filters) !== JSON.stringify(EMPTY_FILTERS) ? () => setFilters(EMPTY_FILTERS) : undefined}
          />
          <div className="mt-6 flex flex-wrap gap-3">
            <Link
              href="/auth/register?role=acheteur"
              className="inline-flex min-h-12 items-center rounded-full bg-ink px-6 font-semibold text-white"
            >
              {messages.homeBuyCta}
            </Link>
            <Link
              href="/demo"
              className="inline-flex min-h-12 items-center rounded-full border border-line px-6 font-semibold"
            >
              {messages.homeDemo}
            </Link>
          </div>
        </section>

        <section className="mt-10 grid gap-4 border-t border-line pt-8 sm:grid-cols-2">
          <Link href="/auth/register?role=livreur" className="flex items-center gap-4 rounded-2xl bg-surface p-5">
            <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl bg-white text-bana-green">
              <Icon name="truck" size={30} />
            </span>
            <span>
              <span className="block font-bold">{messages.homeDriveTitle}</span>
              <span className="block text-sm text-muted">{messages.homeDriveText}</span>
              <span className="mt-1 block font-semibold text-bana-green">{messages.homeDriveCta}</span>
            </span>
          </Link>
          <Link href="/auth/login" className="flex items-center gap-4 rounded-2xl bg-surface p-5">
            <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl bg-white text-ink">
              <Icon name="user" size={30} />
            </span>
            <span>
              <span className="block font-bold">{messages.homeSignIn}</span>
              <span className="block text-sm text-muted">{messages.login}</span>
            </span>
          </Link>
        </section>
      </main>

      <footer className="mt-12 border-t border-line py-6 text-center text-sm text-muted">
        © {new Date().getFullYear()} {APP_NAME}
      </footer>
    </div>
  );
}
