/**
 * Erreurs des fonctions SQL de commande (hints) → clé du texte à afficher (objet FR de i18n.ts).
 * Jamais le message technique de la base.
 */
export type BuyerOrderErrorKey = "notCancellable" | "issueTooLate" | "issueAlready" | "actionFailed";

export function buyerOrderErrorKey(hint: string | null | undefined): BuyerOrderErrorKey {
  switch (hint) {
    case "not_cancellable":
      return "notCancellable";
    case "too_late":
      return "issueTooLate";
    case "already_reported":
      return "issueAlready";
    default:
      return "actionFailed";
  }
}

/** Le code client ne sert qu'entre la confirmation et la remise : ni avant, ni après, ni annulé. */
export function showsDeliveryCode(statut: string): boolean {
  return statut === "confirmee" || statut === "en_livraison";
}

/** Erreur d'inscription de Supabase Auth (souvent en anglais) → texte simple, sans détail technique. */
export function isDatabaseSignupError(message: string): boolean {
  return /database error/i.test(message);
}
