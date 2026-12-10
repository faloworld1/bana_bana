"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { UserRole } from "@/lib/types";
import { APP_NAME } from "@/lib/constants";
import { getAppMessages, type AppMessages } from "@/lib/i18n";
import { useLocale } from "@/contexts/LocaleContext";
import LanguageSwitcher from "@/components/LanguageSwitcher";
import { speak, stopSpeaking, useCanSpeak } from "@/components/voice/speak";

interface NavItem {
  href: string;
  label: string;
}

const NAV: Record<UserRole, (messages: AppMessages) => NavItem[]> = {
  agriculteur: (messages) => [
    { href: "/agriculteur", label: `🏠 ${messages.navHome}` },
    { href: "/agriculteur/nouveau", label: `📷 ${messages.navAdd}` },
    { href: "/agriculteur/messages", label: `💬 ${messages.navMessages}` },
  ],
  acheteur: (messages) => [
    { href: "/acheteur", label: `🛒 ${messages.navCatalog}` },
    { href: "/acheteur/commandes", label: `📦 ${messages.navOrders}` },
    { href: "/acheteur/messages", label: `💬 ${messages.navMessages}` },
  ],
  livreur: (messages) => [
    { href: "/livreur", label: `🛵 ${messages.navMissions}` },
    { href: "/livreur/historique", label: `📋 ${messages.navHistory}` },
    { href: "/livreur/messages", label: `💬 ${messages.navMessages}` },
  ],
};

export default function RoleNav() {
  const pathname = usePathname();
  const { profile, signOut } = useAuth();
  const { locale } = useLocale();
  if (!profile) return null;

  const messages = getAppMessages(locale);
  const items = NAV[profile.role](messages);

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
          <span>{messages.signOut}</span>
        </button>
      </div>
      {profile.role === "agriculteur" && <FarmerReadAloud />}
    </nav>
  );
}

function FarmerReadAloud() {
  const { locale } = useLocale();
  const messages = getAppMessages(locale);
  const available = useCanSpeak(locale);

  useEffect(() => stopSpeaking, []);

  const readScreen = () => {
    const text = document.querySelector("main")?.innerText.trim();
    if (text) speak(text, locale);
  };

  // Sans voix dans la langue choisie (souvent le wolof), pas de bouton : jamais une voix française pour du wolof.
  if (!available) return null;

  return (
    <button
      type="button"
      onClick={readScreen}
      aria-label={messages.readScreen}
      title={messages.readScreen}
      className="fixed bottom-24 right-4 z-[60] min-h-16 rounded-full bg-bana-orange px-5 font-bold text-white shadow-lg disabled:opacity-70"
    >
      🔊 {messages.readScreen}
    </button>
  );
}

export function RoleHeader({ title, wolof }: { title: string; wolof?: string }) {
  const { profile } = useAuth();
  return (
    <header className="bg-bana-green-dark text-white px-4 py-4">
      <div className="max-w-lg mx-auto flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs opacity-75">{APP_NAME}</p>
          <h1 className="text-xl font-bold">{title}</h1>
          {wolof && <p className="text-sm text-bana-gold">{wolof}</p>}
          {profile && (
            <p className="text-xs mt-1 opacity-80">👤 {profile.nom}</p>
          )}
        </div>
        <LanguageSwitcher />
      </div>
    </header>
  );
}
