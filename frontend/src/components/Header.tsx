"use client";

import type { ReactNode } from "react";
import LanguageSwitcher from "@/components/LanguageSwitcher";
import Logo from "@/components/ui/Logo";

/** En-tête des pages publiques (accueil, connexion) : marque, contenu central facultatif, langue. */
export default function Header({ children, actions }: { children?: ReactNode; actions?: ReactNode }) {
  return (
    <header className="sticky top-0 z-40 border-b border-line bg-white">
      <div className="mx-auto flex max-w-6xl items-center gap-3 px-4 py-2.5">
        <Logo />
        <div className="hidden flex-1 md:block">{children}</div>
        <div className="ml-auto flex items-center gap-2">
          <LanguageSwitcher />
          {actions}
        </div>
      </div>
    </header>
  );
}
