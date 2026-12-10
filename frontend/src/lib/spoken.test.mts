// Cohérence des phrases dites et du catalogue des clips à enregistrer (npm test).
import assert from "node:assert/strict";
import { test } from "node:test";
import { APP_MESSAGES } from "@/lib/i18n";
import {
  productSpokenValue,
  SPOKEN_KEYS,
  spokenGuideStep,
  spokenMessage,
  type SpokenValue,
  wolofClipCatalog,
} from "@/lib/spoken";
import { splitTemplate } from "@/lib/spokenCore";

const catalogIds = new Set(wolofClipCatalog().map((clip) => clip.id));
const variablesOf = (template: string) =>
  splitTemplate(template).flatMap((part) => (part.kind === "variable" ? [part.name] : [])).sort();

test("le catalogue n'a pas de doublon", () => {
  assert.equal(catalogIds.size, wolofClipCatalog().length);
});

test("chaque texte dit a les mêmes {variables} en français et en wolof", () => {
  for (const key of SPOKEN_KEYS) {
    assert.deepEqual(variablesOf(APP_MESSAGES.wo[key]), variablesOf(APP_MESSAGES.fr[key]), key);
  }
});

test("tous les clips d'une phrase dite sont dans le catalogue", () => {
  const values: Record<string, SpokenValue> = {
    nom: productSpokenValue("Tomates", "wo"),
    quantite: 1250,
    prix: { price: 800 },
    poids: 120,
    frais: { price: 3500 },
    champs: { labels: ["spokenQuantity", "spokenPrice"] },
  };
  for (const key of SPOKEN_KEYS) {
    const phrase = spokenMessage("wo", key, values);
    assert.ok(phrase.clips, `${key} devrait pouvoir être dit`);
    for (const id of phrase.clips) assert.ok(catalogIds.has(id), `${key} : clip ${id} absent du catalogue`);
  }
  APP_MESSAGES.wo.guideSteps.forEach((_, index) => {
    for (const id of spokenGuideStep("wo", index).clips ?? []) assert.ok(catalogIds.has(id), id);
  });
  for (let n = 1; n <= 200_000; n += n < 2000 ? 7 : 997) {
    const phrase = spokenMessage("wo", "assistantPublish", { ...values, quantite: n, prix: { price: n } });
    assert.ok(phrase.clips, String(n));
    for (const id of phrase.clips) assert.ok(catalogIds.has(id), `${n} : ${id}`);
  }
});

test("un nom inconnu ou une quantité décimale ne se dit pas (pas de phrase à trous)", () => {
  assert.equal(spokenMessage("wo", "photoQuestion", { nom: productSpokenValue("Bissap", "wo") }).clips, null);
  assert.equal(
    spokenMessage("wo", "assistantPublish", {
      nom: productSpokenValue("Tomate", "wo"),
      quantite: 2.5,
      prix: { price: 800 },
    }).clips,
    null
  );
});

test("en français, pas de clips (synthèse vocale de l'appareil)", () => {
  assert.equal(spokenMessage("fr", "assistantOrders").clips, null);
});
