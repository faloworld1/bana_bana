/**
 * Numéros sénégalais : saisie libre (« 77 123 45 67 », « 00221 77… », « +221-77… ») ramenée au
 * format international +221XXXXXXXXX. Même règle qu'en base (public.try_normalize_sn_phone) :
 * mobiles 70 à 78, fixes 33 à 39, neuf chiffres après l'indicatif.
 */
export const SN_PHONE_PATTERN = /^\+221(7[0-8]|3[3-9])\d{7}$/;

export function normalizeSenegalPhone(input: string | null | undefined): string | null {
  // Exactement la règle SQL : blancs collés (insécables, tabulation) lus comme une espace.
  const raw = (input ?? "").replace(/[\u00A0\u202F\u2009\t\r\n]/g, " ").replace(/^ +| +$/g, "");
  if (!raw) return null;
  // Séparateurs courants seulement ; toute autre lettre ou symbole rend le numéro invalide.
  if (/[^\d .\-()+/]/.test(raw)) return null;
  let digits = raw.replace(/[ .\-()/]/g, "");
  if (digits.startsWith("+")) digits = digits.slice(1);
  else if (digits.startsWith("00")) digits = digits.slice(2);
  else if (digits.length === 9) digits = `221${digits}`;
  if (!/^\d+$/.test(digits)) return null;
  const e164 = `+${digits}`;
  return SN_PHONE_PATTERN.test(e164) ? e164 : null;
}

/** Affichage lisible : +221 77 123 45 67. */
export function formatSenegalPhone(e164: string): string {
  const m = /^\+221(\d{2})(\d{3})(\d{2})(\d{2})$/.exec(e164);
  return m ? `+221 ${m[1]} ${m[2]} ${m[3]} ${m[4]}` : e164;
}
