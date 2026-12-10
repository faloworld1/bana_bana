import type { Locale } from "@/contexts/LocaleContext";
import { QUICK_PRODUCTS } from "@/lib/constants";
import { APP_MESSAGES, type AppMessages, fillMessage, formatPriceCfa } from "@/lib/i18n";
import {
  type ClipId,
  messageClipId,
  NUMBER_WORDS,
  productClipId,
  splitTemplate,
  UNIT_WORDS,
  wolofNumberClips,
  wolofPriceClips,
} from "@/lib/spokenCore";

/** Clés de i18n.ts dont la valeur est un texte simple. */
export type TextMessageKey = {
  [K in keyof AppMessages]: AppMessages[K] extends string ? K : never;
}[keyof AppMessages];

/** Valeur insérée dans un texte, avec ce qu'il faut pour la dire. */
export type SpokenValue =
  | number
  | { price: number }
  | { product: string; label: string }
  | { labels: TextMessageKey[] }
  /** Texte libre (par exemple un nom de produit inconnu) : aucun clip possible. */
  | string;

/** Texte affiché + clips wolof pour le dire ; clips null s'il manque un morceau que l'on ne sait pas dire. */
export interface SpokenPhrase {
  text: string;
  clips: ClipId[] | null;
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
  key: TextMessageKey,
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
  /** Texte wolof à lire, tel qu'il est écrit dans i18n.ts. */
  text: string;
  /** Phrase entière, pour que le locuteur sache dans quel contexte il lit le morceau. */
  context: string;
}

/** Tous les clips wolof à enregistrer, tirés de i18n.ts, des nombres, des unités et des produits courants. */
export function wolofClipCatalog(): ClipToRecord[] {
  const messages = APP_MESSAGES.wo;
  const catalog: ClipToRecord[] = [];
  for (const [key, value] of Object.entries(messages)) {
    if (typeof value !== "string") continue;
    for (const part of splitTemplate(value)) {
      if (part.kind === "literal") catalog.push({ id: messageClipId(key, part.index), text: part.text, context: value });
    }
  }
  messages.guideSteps.forEach((step, index) => {
    catalog.push({ id: messageClipId(`guideSteps.${index}.title`, 0), text: step.title, context: step.title });
    catalog.push({ id: messageClipId(`guideSteps.${index}.description`, 0), text: step.description, context: step.description });
  });
  for (const [id, word] of Object.entries({ ...NUMBER_WORDS, ...UNIT_WORDS })) {
    catalog.push({ id, text: word, context: id.startsWith("num.") ? "Nombre" : "Unité de prix" });
  }
  for (const product of QUICK_PRODUCTS) {
    catalog.push({ id: productClipId(product.name), text: product.wolof, context: `Produit : ${product.name}` });
  }
  return catalog;
}
