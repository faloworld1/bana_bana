/**
 * Mesures du test terrain (phase 6) : activées seulement si le site est construit avec
 * NEXT_PUBLIC_FIELD_TEST=1, et seulement pour les participants inscrits en base. Mesures pseudonymes
 * (liées au compte) : ni texte dicté, ni audio, ni prix ; seulement la tâche, la durée et si les valeurs
 * dictées ont été corrigées avant publication (table field_test_events).
 */
import type { Locale } from "@/contexts/LocaleContext";

export const FIELD_TEST_ENABLED = process.env.NEXT_PUBLIC_FIELD_TEST === "1";

export interface Dictated {
  prix: number | null;
  quantite: number | null;
}

export interface DictationOutcome {
  prix_dicte: boolean;
  prix_corrige: boolean | null;
  quantite_dictee: boolean;
  quantite_corrigee: boolean | null;
}

const same = (a: number, b: number) => Math.abs(a - b) < 0.005;

/**
 * Compare ce que la voix a rempli et ce qui est publié. « Corrigé » = l'agriculteur a changé la valeur
 * après l'avoir entendue : c'est la mesure des erreurs de compréhension des prix et quantités.
 * null quand rien n'a été dicté pour ce champ (pas de mesure, et pas une réussite).
 */
export function dictationOutcome(dictated: Dictated, published: { prix: number; quantite: number }): DictationOutcome {
  return {
    prix_dicte: dictated.prix != null,
    prix_corrige: dictated.prix == null ? null : !same(dictated.prix, published.prix),
    quantite_dictee: dictated.quantite != null,
    quantite_corrigee: dictated.quantite == null ? null : !same(dictated.quantite, published.quantite),
  };
}

export function elapsedSeconds(startedAt: number, now = Date.now()): number {
  return Math.max(0, Math.min(7200, Math.round((now - startedAt) / 1000)));
}

export interface FieldEvent {
  tache: "publier_produit" | "livrer";
  resultat: "reussi" | "echec";
  langue: Locale;
  duree_s: number;
  voix?: boolean;
  prix_dicte?: boolean;
  prix_corrige?: boolean | null;
  quantite_dictee?: boolean;
  quantite_corrigee?: boolean | null;
  essais_code?: number;
}

/** Envoi sans attente ni erreur visible : une mesure perdue ne doit jamais gêner l'utilisateur. */
export function recordFieldEvent(event: FieldEvent): void {
  if (!FIELD_TEST_ENABLED) return;
  void import("@/lib/supabase/client")
    .then(({ createClient }) => createClient().from("field_test_events").insert(event))
    .catch(() => undefined);
}
