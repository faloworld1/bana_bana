import type { Metadata } from "next";
import { APP_NAME } from "@/lib/constants";
import { PAGE_META } from "@/lib/i18n";

/**
 * Adresse publique du site, pour les liens absolus (aperçus de partage, sitemap, robots.txt).
 * Serveur seulement. Sur Vercel, l'adresse de production est fournie automatiquement.
 */
export const SITE_URL = (
  process.env.NEXT_PUBLIC_SITE_URL ||
  (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : "") ||
  "http://localhost:3000"
).replace(/\/$/, "");

/**
 * Balises d'une page publique : titre, description, adresse canonique et aperçu de partage.
 * Next.js remplace l'objet openGraph du parent au lieu de le compléter : on le redonne en entier, image comprise
 * (celle de app/opengraph-image.tsx).
 */
export function publicPageMetadata(meta: { title: string; description: string }, path: string): Metadata {
  const title = `${meta.title} · ${APP_NAME}`;
  const image = { url: "/opengraph-image", width: 1200, height: 630, alt: PAGE_META.shareImageAlt };
  return {
    title: meta.title,
    description: meta.description,
    alternates: { canonical: path },
    openGraph: { type: "website", siteName: APP_NAME, locale: "fr_SN", title, description: meta.description, url: path, images: [image] },
    twitter: { card: "summary_large_image", title, description: meta.description, images: [image] },
  };
}

/** Espace connecté : un titre d'onglet, et pas d'indexation par les moteurs de recherche. */
export function privateAreaMetadata(title: string): Metadata {
  return { title, robots: { index: false, follow: false } };
}
