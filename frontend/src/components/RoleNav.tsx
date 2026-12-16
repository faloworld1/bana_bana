"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { UserRole } from "@/lib/types";
import { getAppMessages, type AppMessages } from "@/lib/i18n";
import { useLocale } from "@/contexts/LocaleContext";
import LanguageSwitcher from "@/components/LanguageSwitcher";
import Icon, { type IconName } from "@/components/ui/Icon";
import Logo from "@/components/ui/Logo";
import { useIsStaff } from "@/lib/staff";
import { STAFF } from "@/lib/staffMessages";
import { speak, stopSpeaking, useCanSpeak } from "@/components/voice/speak";

interface NavItem {
  href: string;
  label: string;
  icon: IconName;
}

const NAV: Record<UserRole, (messages: AppMessages) => NavItem[]> = {
  agriculteur: (messages) => [
    { href: "/agriculteur", label: messages.navHome, icon: "home" },
    { href: "/agriculteur/nouveau", label: messages.navAdd, icon: "camera" },
    { href: "/agriculteur/messages", label: messages.navMessages, icon: "chat" },
  ],
  acheteur: (messages) => [
    { href: "/acheteur", label: messages.navCatalog, icon: "search" },
    { href: "/acheteur/commandes", label: messages.navOrders, icon: "box" },
    { href: "/acheteur/messages", label: messages.navMessages, icon: "chat" },
  ],
  livreur: (messages) => [
    { href: "/livreur", label: messages.navMissions, icon: "truck" },
    { href: "/livreur/historique", label: messages.navHistory, icon: "list" },
    { href: "/livreur/messages", label: messages.navMessages, icon: "chat" },
  ],
};

/** Barre d'onglets du bas : icône au trait + libellé, onglet actif en vert avec un trait au-dessus. */
export default function RoleNav() {
  const pathname = usePathname();
  const { profile, signOut } = useAuth();
  const { locale } = useLocale();
  if (!profile) return null;

  const messages = getAppMessages(locale);
  const items = NAV[profile.role](messages);
  // L'onglet le plus précis gagne (« /acheteur/commandes » plutôt que « /acheteur »).
  const activeHref = items
    .filter((item) => pathname === item.href || pathname.startsWith(item.href + "/"))
    .sort((a, b) => b.href.length - a.href.length)[0]?.href;

  return (
    <nav className="safe-area-pb fixed bottom-0 left-0 right-0 z-50 border-t border-line bg-white">
      <div className="mx-auto flex max-w-3xl">
        {items.map((item) => {
          const active = item.href === activeHref;
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? "page" : undefined}
              className={`relative flex min-h-16 flex-1 flex-col items-center justify-center gap-1 text-[0.8rem] font-semibold ${
                active ? "text-bana-green" : "text-muted"
              }`}
            >
              {active && <span className="absolute inset-x-6 top-0 h-[3px] rounded-b-full bg-bana-green" aria-hidden="true" />}
              <Icon name={item.icon} size={24} />
              {item.label}
            </Link>
          );
        })}
        <button
          type="button"
          onClick={() => signOut()}
          className="flex min-h-16 flex-1 flex-col items-center justify-center gap-1 text-[0.8rem] font-semibold text-muted"
        >
          <Icon name="logout" size={24} />
          {messages.signOut}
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
      className="fixed bottom-20 right-4 z-[60] min-h-14 rounded-full bg-ink px-5 font-bold text-white shadow-lg"
    >
      🔊 {messages.readScreen}
    </button>
  );
}

/**
 * En-tête des écrans connectés : barre blanche (marque, langue, compte), puis le titre de la page.
 * `children` : contenu sous le titre (par exemple la recherche du catalogue).
 */
export function RoleHeader({
  title,
  wolof,
  children,
  wide = false,
}: {
  title: string;
  wolof?: string;
  children?: ReactNode;
  /** Largeur du catalogue (grille) au lieu de la colonne des écrans agriculteur et livreur. */
  wide?: boolean;
}) {
  const { profile } = useAuth();
  const isStaff = useIsStaff();
  const width = wide ? "max-w-6xl" : "max-w-lg";
  return (
    <header className="sticky top-0 z-40 border-b border-line bg-white">
      <div className={`mx-auto flex ${width} items-center justify-between gap-3 px-4 py-2`}>
        <Logo href={profile ? `/${profile.role}` : "/"} />
        <div className="flex items-center gap-2">
          {isStaff && (
            <Link href="/equipe" className="inline-flex min-h-12 items-center rounded-full px-3 text-sm font-semibold hover:bg-surface">
              {STAFF.link}
            </Link>
          )}
          <LanguageSwitcher />
          {profile && (
            <span
              title={profile.nom}
              aria-label={profile.nom}
              className="hidden h-10 w-10 items-center justify-center rounded-full bg-surface text-sm font-bold text-ink sm:flex"
            >
              {profile.nom.trim().charAt(0).toUpperCase() || <Icon name="user" size={18} />}
            </span>
          )}
        </div>
      </div>
      <div className={`mx-auto ${width} px-4 pb-3`}>
        <h1 className="text-[1.6rem] font-extrabold leading-tight tracking-tight">{title}</h1>
        {wolof && <p className="text-sm text-muted">{wolof}</p>}
        {children && <div className="mt-3">{children}</div>}
      </div>
    </header>
  );
}
