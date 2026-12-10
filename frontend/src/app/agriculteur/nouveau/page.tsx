"use client";

import RoleNav, { RoleHeader } from "@/components/RoleNav";
import RequireAuth from "@/components/RequireAuth";
import NewProductForm from "@/components/farmer/NewProductForm";
import { getAppMessages } from "@/lib/i18n";
import { useLocale } from "@/contexts/LocaleContext";

export default function NouveauProduitPage() {
  const { locale } = useLocale();
  const messages = getAppMessages(locale);
  return (
    <RequireAuth role="agriculteur">
      <div className="min-h-screen bg-bana-cream pb-20">
        <RoleHeader
          title={messages.farmerAdd}
          wolof={locale === "wo" ? "Jël nataal, dajale, yónnee" : undefined}
        />
        <main className="max-w-lg mx-auto px-4 py-4">
          <NewProductForm />
        </main>
        <RoleNav />
      </div>
    </RequireAuth>
  );
}
