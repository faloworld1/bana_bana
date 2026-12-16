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
 * À FAIRE RELIRE par un locuteur natif AVANT d'enregistrer : les mots des nombres ci-dessous
 * (surtout zéro, million et « franc »), la forme en « -i » des multiplicateurs
 * (« ñaari téeméer » = 200, « ñetti junni » = 3000), l'enchaînement avec « ak », et les grands
 * multiplicateurs (11 000 = « fukk ak benn junni » peut s'entendre 10 + 1000).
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
  // Forme devant téeméer, junni, milyoŋ : « ñaari téeméer » (200).
  "num.2i": "ñaari",
  "num.3i": "ñetti",
  "num.4i": "ñeenti",
  "num.5i": "juróomi",
  "num.6i": "juróom-benni",
  "num.7i": "juróom-ñaari",
  "num.8i": "juróom-ñetti",
  "num.9i": "juróom-ñeenti",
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
  if (hundreds) groups.push(hundreds === 1 ? ["num.100"] : [`num.${hundreds}i`, "num.100"]);
  if (tens === 1) groups.push(["num.10"]);
  else if (tens === 3) groups.push(["num.30"]);
  else if (tens > 1) groups.push([`num.${tens}`, "num.10"]);
  if (units) groups.push([`num.${units}`]);
  return groups;
}

function joinWithAk(groups: ClipId[][]): ClipId[] {
  return groups.flatMap((group, index) => (index === 0 ? group : ["num.ak", ...group]));
}

/** « ñetti junni » (3000), « téeméer ak … junni » au-delà de 9 (à faire relire). */
function multiplied(count: number, unit: ClipId): ClipId[] {
  if (count === 1) return [unit];
  if (count < 10) return [`num.${count}i`, unit];
  return [...joinWithAk(belowThousand(count)), unit];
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
  if (millions) groups.push(multiplied(millions, "num.1000000"));
  if (thousands) groups.push(multiplied(thousands, "num.1000"));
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

/** Retire les pictogrammes (✅, ❌…) d'un texte à lire : ils s'affichent mais ne se disent pas. */
export function withoutEmoji(text: string): string {
  return text
    .replace(/[\u2190-\u2BFF\uFE0F]|\uD83C[\uDC00-\uDFFF]|\uD83D[\uDC00-\uDFFF]|\uD83E[\uDD00-\uDFFF]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Empreinte courte d'un texte (FNV-1a 32 bits). Elle est mise dans le nom du fichier du clip :
 * si le texte change dans i18n.ts, l'ancien clip n'est plus joué (il serait faux ou décalé).
 */
export function textFingerprint(text: string): string {
  let hash = 0x811c9dc5;
  const normalized = withoutEmoji(text.normalize("NFC"));
  for (let i = 0; i < normalized.length; i += 1) {
    hash ^= normalized.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(16).padStart(8, "0");
}

/** Nom de fichier d'un clip, sans extension : msg.assistantOrders.0--1a2b3c4d */
export function clipFileStem(id: ClipId, fingerprint: string): string {
  return `${id}--${fingerprint}`;
}

export interface ClipManifestEntry {
  file: string;
  fingerprint: string;
}

/** Vrai si le clip enregistré correspond encore au texte actuel. */
export function isClipCurrent(entry: ClipManifestEntry | undefined, expectedFingerprint: string | undefined): boolean {
  return Boolean(entry && expectedFingerprint && entry.fingerprint === expectedFingerprint);
}

/**
 * Joue des clips l'un après l'autre et s'arrête au premier échec ou à l'annulation :
 * jamais de phrase dite avec un trou (un nombre manquant dans un prix, par exemple).
 * Renvoie true si toute la phrase a été dite.
 */
export async function playClipSequence(
  urls: string[],
  playOne: (url: string) => Promise<boolean>,
  isCancelled: () => boolean
): Promise<boolean> {
  for (const url of urls) {
    if (isCancelled()) return false;
    if (!(await playOne(url))) return false;
  }
  return urls.length > 0 && !isCancelled();
}

/** Chiffres dits, en wolof (graphies courantes de la transcription ; à faire relire) et en français. */
const DIGIT_WORDS: Record<string, string> = {
  tus: "0", benn: "1",
  "ñaar": "2", naar: "2", nyaar: "2", niaar: "2",
  "ñett": "3", nett: "3", nyett: "3", "ñatt": "3", natt: "3",
  "ñeent": "4", neent: "4", nyeent: "4",
  "juróom": "5", juroom: "5",
  "zéro": "0", zero: "0", un: "1", une: "1", deux: "2", trois: "3", quatre: "4", cinq: "5", six: "6", sept: "7", huit: "8", neuf: "9",
};
const WOLOF_FIVE = ["juróom", "juroom"];
/** Dizaines et centaines : un code dit ainsi (« quatre-vingt-trois ») serait mal lu, on le redemande. */
const NUMBER_WORDS_REFUSED = [
  "dix", "onze", "douze", "treize", "quatorze", "quinze", "seize", "vingt", "vingts", "trente", "quarante",
  "cinquante", "soixante", "cent", "cents", "mille", "fukk", "fanweer", "téeméer", "teemeer", "junni",
];

function digitWord(token: string | undefined): string | undefined {
  return token !== undefined && Object.prototype.hasOwnProperty.call(DIGIT_WORDS, token) ? DIGIT_WORDS[token] : undefined;
}

/**
 * Code de livraison dicté (« 4 7 0 2 », « quatre sept zéro deux », « ñeent juróom ñaar tus ñaar ») :
 * renvoie les chiffres dans l'ordre, ou null s'il n'y en a pas exactement `length`.
 * Si la phrase contient des chiffres écrits, seuls ceux-là comptent (« un », « benn » y sont des articles).
 * On ne devine pas : un code douteux est redemandé, car chaque essai raté rapproche du blocage.
 */
export function codeDigitsFromSpeech(text: string, length = 4): string | null {
  const tokens = text.toLowerCase().normalize("NFC").split(/[\s,.;:!?'’-]+/).filter(Boolean);
  if (tokens.some((token) => NUMBER_WORDS_REFUSED.indexOf(token) >= 0)) return null;
  const written = tokens.filter((token) => /^[0-9]+$/.test(token)).join("");
  if (written) return written.length === length ? written : null;

  let digits = "";
  for (let i = 0; i < tokens.length; i += 1) {
    const digit = digitWord(tokens[i]);
    if (!digit) continue;
    // Wolof : « juróom benn » = 6 … « juróom ñeent » = 9.
    const next = digitWord(tokens[i + 1]);
    if (WOLOF_FIVE.indexOf(tokens[i]) >= 0 && next && ["1", "2", "3", "4"].indexOf(next) >= 0
      && tokens[i + 1] !== "deux" && tokens[i + 1] !== "trois" && tokens[i + 1] !== "quatre") {
      digits += String(5 + Number(next));
      i += 1;
      continue;
    }
    digits += digit;
  }
  return digits.length === length ? digits : null;
}
