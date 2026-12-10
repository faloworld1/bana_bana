"use client";

import Link from "next/link";
import RoleNav, { RoleHeader } from "@/components/RoleNav";
import RequireAuth from "@/components/RequireAuth";
import FarmerProductList from "@/components/farmer/FarmerProductList";
import FarmerOrders from "@/components/farmer/FarmerOrders";
import FarmerLocationSetup from "@/components/farmer/FarmerLocationSetup";
import FarmerAssistant from "@/components/farmer/FarmerAssistant";
import WalletSummary from "@/components/WalletSummary";
import { getAppMessages } from "@/lib/i18n";
import { useLocale } from "@/contexts/LocaleContext";

export default function AgriculteurPage() {
  const { locale } = useLocale();
  const messages = getAppMessages(locale);
  const actions = [
    { href: "#produits", icon: "🌱", label: messages.farmerProducts },
    { href: "/agriculteur/nouveau", icon: "📷", label: messages.farmerAdd },
    { href: "#commandes", icon: "📦", label: messages.farmerOrders },
    { href: "/agriculteur/guide", icon: "❓", label: messages.farmerHelp },
  ];

  return (
    <RequireAuth role="agriculteur">
      <div className="min-h-screen bg-bana-cream pb-20">
        <RoleHeader title={messages.farmerTitle} />
        <main className="max-w-lg mx-auto px-4 py-4">
          <FarmerLocationSetup />
          <FarmerAssistant />
          <section aria-label={messages.farmerShortcuts} className="mb-6 grid grid-cols-2 gap-3">
            {actions.slice(0, 3).map((action) => (
              <Link
                key={action.href}
                href={action.href}
                className="flex min-h-32 flex-col items-center justify-center rounded-2xl bg-white p-3 text-center shadow-sm active:scale-[0.98]"
              >
                <span aria-hidden="true" className="text-4xl">{action.icon}</span>
                <span className="mt-2 text-base font-bold text-bana-green">{action.label}</span>
              </Link>
            ))}
            <WalletSummary />
            <Link
              href={actions[3].href}
              className="flex min-h-32 flex-col items-center justify-center rounded-2xl bg-white p-3 text-center shadow-sm active:scale-[0.98]"
            >
              <span aria-hidden="true" className="text-4xl">{actions[3].icon}</span>
              <span className="mt-2 text-base font-bold text-bana-green">{actions[3].label}</span>
            </Link>
          </section>
          <FarmerOrders />
          <FarmerProductList />
        </main>
        <RoleNav />
      </div>
    </RequireAuth>
  );
}
