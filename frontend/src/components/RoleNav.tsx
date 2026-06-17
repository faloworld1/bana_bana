"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useAuth } from "@/contexts/AuthContext";
import { UserRole } from "@/lib/types";
import { APP_NAME } from "@/lib/constants";

interface NavItem {
  href: string;
  label: string;
}

const NAV: Record<UserRole, NavItem[]> = {
  agriculteur: [
    { href: "/agriculteur", label: "🏠 Kër" },
    { href: "/agriculteur/nouveau", label: "📷 Bees" },
    { href: "/agriculteur/messages", label: "💬" },
  ],
  acheteur: [
    { href: "/acheteur", label: "🛒 Catalogue" },
    { href: "/acheteur/commandes", label: "📦 Commandes" },
    { href: "/acheteur/messages", label: "💬 Messages" },
  ],
  livreur: [
    { href: "/livreur", label: "🛵 Missions" },
    { href: "/livreur/historique", label: "📋 Historique" },
    { href: "/livreur/messages", label: "💬 Messages" },
  ],
};

export default function RoleNav() {
  const pathname = usePathname();
  const { profile, signOut } = useAuth();
  if (!profile) return null;

  const items = NAV[profile.role];

  return (
    <nav className="fixed bottom-0 left-0 right-0 bg-white border-t border-gray-200 z-50 safe-area-pb">
      <div className="max-w-lg mx-auto flex justify-around py-2">
        {items.map((item) => {
          const active = pathname === item.href || pathname.startsWith(item.href + "/");
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`flex flex-col items-center px-3 py-1 text-xs font-medium transition-colors ${
                active ? "text-bana-green" : "text-gray-500"
              }`}
            >
              <span className="text-lg">{item.label.split(" ")[0]}</span>
              <span>{item.label.split(" ").slice(1).join(" ")}</span>
            </Link>
          );
        })}
        <button
          onClick={() => signOut()}
          className="flex flex-col items-center px-3 py-1 text-xs font-medium text-gray-400"
        >
          <span className="text-lg">🚪</span>
          <span>Génn</span>
        </button>
      </div>
    </nav>
  );
}

export function RoleHeader({ title, wolof }: { title: string; wolof?: string }) {
  const { profile } = useAuth();
  return (
    <header className="bg-bana-green-dark text-white px-4 py-4">
      <div className="max-w-lg mx-auto">
        <p className="text-xs opacity-75">{APP_NAME}</p>
        <h1 className="text-xl font-bold">{title}</h1>
        {wolof && <p className="text-sm text-bana-gold">{wolof}</p>}
        {profile && (
          <p className="text-xs mt-1 opacity-80">👤 {profile.nom}</p>
        )}
      </div>
    </header>
  );
}
