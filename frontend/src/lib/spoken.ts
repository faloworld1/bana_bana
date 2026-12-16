import type { Locale } from "@/contexts/LocaleContext";
import { QUICK_PRODUCTS } from "@/lib/constants";
import { APP_MESSAGES, type AppMessages, fillMessage, formatPriceCfa } from "@/lib/i18n";
import {
  type ClipId,
  messageClipId,
  NUMBER_WORDS,
  productClipId,
  splitTemplate,
  textFingerprint,
  UNIT_WORDS,
  withoutEmoji,
  wolofNumberClips,
  wolofPriceClips,
} from "@/lib/spokenCore";

/**
 * Textes de i18n.ts qui sont dits à voix haute. Seuls ceux-là ont des clips à enregistrer :
 * ajouter une clé ici l'ajoute à l'outil /voix-wolof.
 */
export const SPOKEN_KEYS = [
  "assistantSellWhat",
  "assistantPublish",
  "assistantPublishPartial",
  "assistantStock",
  "assistantAcceptOrder",
  "assistantRefuseOrder",
  "assistantOrders",
  "assistantMoney",
  "assistantHelp",
  "assistantNotUnderstood",
  "spokenName",
  "spokenQuantity",
  "spokenPrice",
  "photoQuestion",
  "driverActionFailed",
  "driverMissionTaken",
  "driverCodeInvalid",
  "driverCodeBlocked",
  "driverDelivered",
  "vehicleMissing",
  "vehicleTooSmall",
  "driverAskAccept",
  "driverChooseMission",
  "driverAskPickedUp",
  "driverAskCode",
  "driverCodeHeard",
  "driverNoCurrent",
  "driverHelp",
  "driverAccepted",
  "driverOnTheWay",
  "driverLoadFailed",
  "driverMissionSay",
  "driverMissionSayNoFee",
  "driverTooManyMissions",
  "driverPendingText",
  "driverRefusedText",
  "farmerProductHidden",
  "farmerNewOrder",
  "driverNewMission",
  "alertsEnableHelp",
  "farmerOrderHiddenError",
] as const satisfies readonly (keyof AppMessages)[];

export type SpokenKey = (typeof SPOKEN_KEYS)[number];

/** Valeur insérée dans un texte, avec ce qu'il faut pour la dire. */
export type SpokenValue =
  | number
  | { price: number }
  | { product: string; label: string }
  | { labels: SpokenKey[] }
  /** Texte libre (par exemple un nom de produit inconnu) : aucun clip possible. */
  | string;

/** Texte affiché + clips wolof pour le dire ; clips null s'il manque un morceau que l'on ne sait pas dire. */
export interface SpokenPhrase {
  text: string;
  clips: ClipId[] | null;
}

const singular = (name: string) => name.trim().toLowerCase().replace(/(?<=\w{3})[sx]$/, "");

/**
 * Nom de produit à dire : un produit courant (« Tomates », « tamaate ») devient le produit connu,
 * avec son clip et son libellé ; sinon texte libre (affiché, jamais dit par clips).
 */
export function productSpokenValue(name: string, locale: Locale, fallbackLabel?: string): SpokenValue {
  const wanted = singular(name);
  const known = QUICK_PRODUCTS.find((item) => singular(item.name) === wanted || singular(item.wolof) === wanted);
  if (!known) return fallbackLabel ?? name;
  return { product: known.name, label: locale === "wo" ? known.wolof : known.name };
}

function valueText(value: SpokenValue, locale: Locale, messages: AppMessages): string {
  if (typeof value === "number" || typeof value === "string") return String(value);
  if ("price" in value) return formatPriceCfa(value.price, locale);
  if ("product" in value) return value.label;
  return value.labels.map((key) => messages[key]).join(", ");
}

function valueClips(value: SpokenValue): ClipId[] | null {
  if (typeof value === "string") return null;
  if (typeof value === "number") return wolofNumberClips(value);
  if ("price" in value) return wolofPriceClips(value.price);
  if ("product" in value) return [productClipId(value.product)];
  return value.labels.map((key) => messageClipId(key, 0));
}

function templateClips(key: string, template: string, values: Record<string, SpokenValue>): ClipId[] | null {
  const clips: ClipId[] = [];
  for (const part of splitTemplate(template)) {
    if (part.kind === "literal") {
      clips.push(messageClipId(key, part.index));
      continue;
    }
    const value = values[part.name];
    const valueIds = value === undefined ? null : valueClips(value);
    if (!valueIds) return null;
    clips.push(...valueIds);
  }
  return clips;
}

/** Phrase de i18n.ts prête à afficher et, en wolof, à dire par clips. */
export function spokenMessage(
  locale: Locale,
  key: SpokenKey,
  values: Record<string, SpokenValue> = {}
): SpokenPhrase {
  const messages = APP_MESSAGES[locale];
  const template = messages[key];
  const textValues: Record<string, string> = {};
  for (const [name, value] of Object.entries(values)) textValues[name] = valueText(value, locale, messages);
  return {
    text: fillMessage(template, textValues),
    clips: locale === "wo" ? templateClips(key, template, values) : null,
  };
}

/** Une étape du guide : titre puis description. */
export function spokenGuideStep(locale: Locale, index: number): SpokenPhrase {
  const step = APP_MESSAGES[locale].guideSteps[index];
  return {
    text: `${step.title}. ${step.description}`,
    clips: locale === "wo"
      ? [messageClipId(`guideSteps.${index}.title`, 0), messageClipId(`guideSteps.${index}.description`, 0)]
      : null,
  };
}

export interface ClipToRecord {
  id: ClipId;
  /** Texte wolof à lire (sans pictogramme). */
  text: string;
  /** Empreinte du texte : elle change si le texte change dans i18n.ts, et l'ancien clip n'est plus joué. */
  fingerprint: string;
  /** Phrase entière, pour que le locuteur sache dans quel contexte il lit le morceau. */
  context: string;
}

function clip(id: ClipId, text: string, context: string): ClipToRecord {
  const spoken = withoutEmoji(text);
  return { id, text: spoken, fingerprint: textFingerprint(spoken), context: withoutEmoji(context) };
}

let catalogCache: ClipToRecord[] | null = null;

/** Tous les clips wolof à enregistrer : phrases dites, guide, nombres, unités, produits courants. */
export function wolofClipCatalog(): ClipToRecord[] {
  if (catalogCache) return catalogCache;
  const messages = APP_MESSAGES.wo;
  const catalog: ClipToRecord[] = [];
  for (const key of SPOKEN_KEYS) {
    const value = messages[key];
    for (const part of splitTemplate(value)) {
      if (part.kind === "literal") catalog.push(clip(messageClipId(key, part.index), part.text, value));
    }
  }
  messages.guideSteps.forEach((step, index) => {
    catalog.push(clip(messageClipId(`guideSteps.${index}.title`, 0), step.title, step.title));
    catalog.push(clip(messageClipId(`guideSteps.${index}.description`, 0), step.description, step.description));
  });
  for (const [id, word] of Object.entries({ ...NUMBER_WORDS, ...UNIT_WORDS })) {
    catalog.push(clip(id, word, id.startsWith("num.") ? "Nombre" : "Unité de prix"));
  }
  for (const product of QUICK_PRODUCTS) {
    catalog.push(clip(productClipId(product.name), product.wolof, `Produit : ${product.name}`));
  }
  catalogCache = catalog;
  return catalog;
}

/** Empreinte attendue de chaque clip, pour refuser un clip enregistré sur un ancien texte. */
export function expectedFingerprints(): Record<ClipId, string> {
  return Object.fromEntries(wolofClipCatalog().map((entry) => [entry.id, entry.fingerprint]));
}
