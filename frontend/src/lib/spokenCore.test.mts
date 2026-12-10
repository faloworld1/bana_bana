// Lancer avec : npm test (node --test, sans dépendance).
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  productClipId,
  splitTemplate,
  wolofNumberClips,
  wolofNumberText,
  wolofPriceClips,
} from "./spokenCore.ts";

test("nombres simples et dizaines", () => {
  assert.equal(wolofNumberText(1), "benn");
  assert.equal(wolofNumberText(7), "juróom ñaar");
  assert.equal(wolofNumberText(10), "fukk");
  assert.equal(wolofNumberText(15), "fukk ak juróom");
  assert.equal(wolofNumberText(20), "ñaar fukk");
  assert.equal(wolofNumberText(30), "fanweer");
  assert.equal(wolofNumberText(35), "fanweer ak juróom");
  assert.equal(wolofNumberText(60), "juróom benn fukk");
});

test("centaines, milliers et millions", () => {
  assert.equal(wolofNumberText(100), "téeméer");
  assert.equal(wolofNumberText(160), "téeméer ak juróom benn fukk");
  assert.equal(wolofNumberText(300), "ñett téeméer");
  assert.equal(wolofNumberText(1000), "junni");
  assert.equal(wolofNumberText(1250), "junni ak ñaar téeméer ak juróom fukk");
  assert.equal(wolofNumberText(25000), "ñaar fukk ak juróom junni");
  assert.equal(wolofNumberText(2_000_000), "ñaar milyoŋ");
  assert.equal(wolofNumberText(0), "tus");
});

test("on ne dit pas un nombre qu'on ne sait pas dire", () => {
  assert.equal(wolofNumberClips(2.5), null);
  assert.equal(wolofNumberClips(-3), null);
  assert.equal(wolofNumberClips(1_000_000_000), null);
});

test("prix en dërëm quand le compte tombe juste, sinon en francs", () => {
  assert.deepEqual(wolofPriceClips(800), ["num.100", "num.ak", "num.6", "num.10", "unit.derem"]);
  assert.deepEqual(wolofPriceClips(801), [
    "num.8", "num.100", "num.ak", "num.1", "unit.franc",
  ]);
});

test("découpage des textes en morceaux fixes et variables", () => {
  assert.deepEqual(splitTemplate("{nom} la. Ñaata kilo nga am ?"), [
    { kind: "variable", name: "nom" },
    { kind: "literal", text: "la. Ñaata kilo nga am ?", index: 0 },
  ]);
  assert.deepEqual(splitTemplate("Vendre {nom} ? Il manque {champs}."), [
    { kind: "literal", text: "Vendre", index: 0 },
    { kind: "variable", name: "nom" },
    { kind: "literal", text: "? Il manque", index: 1 },
    { kind: "variable", name: "champs" },
  ]);
});

test("identifiant de clip des produits", () => {
  assert.equal(productClipId("Pomme de terre"), "produit.pomme-de-terre");
  assert.equal(productClipId("Maïs"), "produit.mais");
});
