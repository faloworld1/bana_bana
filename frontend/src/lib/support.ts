import { telHref } from "@/lib/driverMissions";

/**
 * Numéro d'assistance de l'équipe (public, pas un secret) : NEXT_PUBLIC_SUPPORT_PHONE.
 * Sans lui, aucun bouton d'appel n'est affiché.
 */
export function supportTelHref(): string | null {
  return telHref(process.env.NEXT_PUBLIC_SUPPORT_PHONE ?? null);
}
