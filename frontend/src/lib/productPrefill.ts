import type { AssistantProduct } from "@/lib/api";

/** Passage des champs compris par l'assistant vers l'écran « nouveau produit ». */
const KEY = "bana-bana:prefill-product";

/** Champs compris, et l'heure où l'agriculteur a commencé à parler (mesure du test terrain). */
export type Prefill = AssistantProduct & { startedAt?: number; demo?: boolean };

export function savePrefill(product: AssistantProduct, meta: { startedAt?: number; demo?: boolean } = {}): void {
  window.sessionStorage.setItem(KEY, JSON.stringify({ ...product, ...meta }));
}

/** Lit puis efface le pré-remplissage (une seule utilisation). */
export function takePrefill(): Prefill | null {
  const raw = window.sessionStorage.getItem(KEY);
  window.sessionStorage.removeItem(KEY);
  if (!raw) return null;
  try {
    const value = JSON.parse(raw) as Prefill;
    return value && typeof value === "object" ? value : null;
  } catch {
    return null;
  }
}
