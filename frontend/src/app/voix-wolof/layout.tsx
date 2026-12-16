import type { Metadata } from "next";

// Outil interne d'enregistrement : pas d'indexation par les moteurs de recherche.
export const metadata: Metadata = {
  title: "Enregistrement des voix wolof",
  robots: { index: false, follow: false },
};

export default function WolofVoiceLayout({ children }: { children: React.ReactNode }) {
  return children;
}
