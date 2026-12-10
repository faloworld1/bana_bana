import type { AssistantProduct } from "@/lib/api";

/** Passage des champs compris par l'assistant vers l'écran « nouveau produit ». */
const KEY = "bana-bana:prefill-product";

export function savePrefill(product: AssistantProduct): void {
  window.sessionStorage.setItem(KEY, JSON.stringify(product));
}

/** Lit puis efface le pré-remplissage (une seule utilisation). */
export function takePrefill(): AssistantProduct | null {
  const raw = window.sessionStorage.getItem(KEY);
  window.sessionStorage.removeItem(KEY);
  if (!raw) return null;
  try {
    const value = JSON.parse(raw) as AssistantProduct;
    return value && typeof value === "object" ? value : null;
  } catch {
    return null;
  }
}
