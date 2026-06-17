"use client";

import RoleNav, { RoleHeader } from "@/components/RoleNav";
import RequireAuth from "@/components/RequireAuth";
import NewProductForm from "@/components/farmer/NewProductForm";
import { WOLOF } from "@/lib/i18n";

export default function NouveauProduitPage() {
  return (
    <RequireAuth role="agriculteur">
      <div className="min-h-screen bg-bana-cream pb-20">
        <RoleHeader title={WOLOF.newProduct} wolof="Jël nataal, dajale, yónnee" />
        <main className="max-w-lg mx-auto px-4 py-4">
          <NewProductForm />
        </main>
        <RoleNav />
      </div>
    </RequireAuth>
  );
}
