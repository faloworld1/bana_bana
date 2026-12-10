/**
 * Cœur de la parole en wolof par clips préenregistrés (phase 4 du plan IA).
 * Fichier sans import, pour pouvoir le tester avec `node --test`.
 *
 * Une phrase dite = une suite d'identifiants de clips :
 *  - `msg.<clé>.<n>` : n-ième morceau fixe d'un texte de i18n.ts (le texte entre les {variables}) ;
 *  - `num.<…>` : mots des nombres, composés comme on compte en wolof ;
 *  - `unit.derem`, `unit.franc` : unités de prix ;
 *  - `produit.<nom>` : nom d'un produit courant.
 *
 * À FAIRE RELIRE par un locuteur natif : les mots des nombres ci-dessous (surtout zéro,
 * million et « franc ») et la façon de les enchaîner avec « ak ».
 */

export type ClipId = string;

export const NUMBER_WORDS: Record<ClipId, string> = {
  "num.0": "tus",
  "num.1": "benn",
  "num.2": "ñaar",
  "num.3": "ñett",
  "num.4": "ñeent",
  "num.5": "juróom",
  "num.6": "juróom benn",
  "num.7": "juróom ñaar",
  "num.8": "juróom ñett",
  "num.9": "juróom ñeent",
  "num.10": "fukk",
  "num.30": "fanweer",
  "num.100": "téeméer",
  "num.1000": "junni",
  "num.1000000": "milyoŋ",
  "num.ak": "ak",
};

export const UNIT_WORDS: Record<ClipId, string> = {
  "unit.derem": "dërëm",
  "unit.franc": "fraŋ",
};

/** Le plus grand nombre que l'on sait dire (au-delà, pas de clips : repli sur le texte). */
export const MAX_SPOKEN_NUMBER = 999_999_999;

function belowThousand(n: number): ClipId[][] {
  const groups: ClipId[][] = [];
  const hundreds = Math.floor(n / 100);
  const tens = Math.floor((n % 100) / 10);
  const units = n % 10;
  if (hundreds) groups.push(hundreds === 1 ? ["num.100"] : [`num.${hundreds}`, "num.100"]);
  if (tens === 1) groups.push(["num.10"]);
  else if (tens === 3) groups.push(["num.30"]);
  else if (tens > 1) groups.push([`num.${tens}`, "num.10"]);
  if (units) groups.push([`num.${units}`]);
  return groups;
}

function joinWithAk(groups: ClipId[][]): ClipId[] {
  return groups.flatMap((group, index) => (index === 0 ? group : ["num.ak", ...group]));
}

/**
 * Clips d'un nombre entier positif, par exemple 160 → téeméer ak juróom benn fukk.
 * Renvoie null pour un nombre non entier, négatif ou trop grand : on ne le dit pas faux.
 */
export function wolofNumberClips(value: number): ClipId[] | null {
  if (!Number.isInteger(value) || value < 0 || value > MAX_SPOKEN_NUMBER) return null;
  if (value === 0) return ["num.0"];
  const millions = Math.floor(value / 1_000_000);
  const thousands = Math.floor((value % 1_000_000) / 1000);
  const rest = value % 1000;
  const groups: ClipId[][] = [];
  if (millions) {
    groups.push(millions === 1 ? ["num.1000000"] : [...joinWithAk(belowThousand(millions)), "num.1000000"]);
  }
  if (thousands) {
    groups.push(thousands === 1 ? ["num.1000"] : [...joinWithAk(belowThousand(thousands)), "num.1000"]);
  }
  groups.push(...belowThousand(rest));
  return joinWithAk(groups);
}

export function wolofNumberText(value: number): string | null {
  const clips = wolofNumberClips(value);
  return clips ? clips.map((id) => NUMBER_WORDS[id]).join(" ") : null;
}

/** Prix au kilo dit en wolof : en dërëm (1 dërëm = 5 F CFA) quand le compte tombe juste, sinon en francs. */
export function wolofPriceClips(valueCfa: number): ClipId[] | null {
  const rounded = Math.round(valueCfa);
  if (rounded % 5 === 0) {
    const derem = wolofNumberClips(rounded / 5);
    return derem ? [...derem, "unit.derem"] : null;
  }
  const francs = wolofNumberClips(rounded);
  return francs ? [...francs, "unit.franc"] : null;
}

/** Vrai si le texte contient au moins une lettre (latin, accents, ñ, ŋ…). */
function hasLetters(text: string): boolean {
  return text.toLowerCase() !== text.toUpperCase();
}

export type TemplatePart = { kind: "literal"; text: string; index: number } | { kind: "variable"; name: string };

/**
 * Découpe un texte « {nom} la. Ñaata kilo nga am ? » en morceaux fixes et variables.
 * Seuls les morceaux qui contiennent des lettres sont numérotés (ils deviennent des clips) ;
 * la ponctuation seule est ignorée.
 */
export function splitTemplate(template: string): TemplatePart[] {
  const parts: TemplatePart[] = [];
  let index = 0;
  template.split(/\{(\w+)\}/).forEach((piece, position) => {
    if (position % 2 === 1) {
      parts.push({ kind: "variable", name: piece });
    } else if (hasLetters(piece)) {
      parts.push({ kind: "literal", text: piece.trim(), index });
      index += 1;
    }
  });
  return parts;
}

export function messageClipId(key: string, index: number): ClipId {
  return `msg.${key}.${index}`;
}

/** « Pomme de terre » → produit.pomme-de-terre */
export function productClipId(referenceName: string): ClipId {
  const slug = referenceName
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
  return `produit.${slug}`;
}
