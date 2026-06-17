"use client";

import Link from "next/link";
import RoleNav, { RoleHeader } from "@/components/RoleNav";
import RequireAuth from "@/components/RequireAuth";
import FarmerProductList from "@/components/farmer/FarmerProductList";
import FarmerOrders from "@/components/farmer/FarmerOrders";
import { WOLOF } from "@/lib/i18n";

export default function AgriculteurPage() {
  return (
    <RequireAuth role="agriculteur">
      <div className="min-h-screen bg-bana-cream pb-20">
        <RoleHeader title={WOLOF.myProducts} wolof="Sama mbay yi" />
        <main className="max-w-lg mx-auto px-4 py-4">
          <Link
            href="/agriculteur/nouveau"
            className="block w-full bg-bana-green text-white text-center py-4 rounded-2xl text-lg font-bold mb-6 active:scale-[0.98] transition-transform"
          >
            📷 {WOLOF.newProduct}
          </Link>
          <FarmerOrders />
          <FarmerProductList />
        </main>
        <RoleNav />
      </div>
    </RequireAuth>
  );
}
