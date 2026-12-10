// Lancer avec : npm test (node --test, sans dépendance).
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  isClipCurrent,
  playClipSequence,
  productClipId,
  textFingerprint,
  withoutEmoji,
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
  assert.equal(wolofNumberText(300), "ñetti téeméer");
  assert.equal(wolofNumberText(600), "juróom-benni téeméer");
  assert.equal(wolofNumberText(1000), "junni");
  assert.equal(wolofNumberText(1250), "junni ak ñaari téeméer ak juróom fukk");
  assert.equal(wolofNumberText(3000), "ñetti junni");
  assert.equal(wolofNumberText(25000), "ñaar fukk ak juróom junni");
  assert.equal(wolofNumberText(2_000_000), "ñaari milyoŋ");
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
    "num.8i", "num.100", "num.ak", "num.1", "unit.franc",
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

test("empreinte : stable, sensible au texte, sans pictogrammes", () => {
  assert.equal(textFingerprint("Maa ngi ubbi"), textFingerprint("Maa ngi ubbi"));
  assert.notEqual(textFingerprint("Maa ngi ubbi"), textFingerprint("Maa ngi ubbi sa"));
  assert.match(textFingerprint("x"), /^[0-9a-f]{8}$/);
  assert.equal(withoutEmoji("Bësal ✅ ngir nangu."), "Bësal ngir nangu.");
  assert.equal(textFingerprint("Bësal ✅ ngir"), textFingerprint("Bësal ngir"));
});

test("un clip périmé n'est pas joué", () => {
  assert.equal(isClipCurrent({ file: "a--11111111.mp3", fingerprint: "11111111" }, "11111111"), true);
  assert.equal(isClipCurrent({ file: "a--11111111.mp3", fingerprint: "11111111" }, "22222222"), false);
  assert.equal(isClipCurrent(undefined, "11111111"), false);
});

test("la séquence s'arrête au premier clip en échec ou à l'annulation", async () => {
  const played: string[] = [];
  const ok = await playClipSequence(["a", "b", "c"], async (url) => {
    played.push(url);
    return url !== "b";
  }, () => false);
  assert.equal(ok, false);
  assert.deepEqual(played, ["a", "b"]);

  let cancelled = false;
  const heard: string[] = [];
  const done = await playClipSequence(["a", "b"], async (url) => {
    heard.push(url);
    cancelled = true;
    return true;
  }, () => cancelled);
  assert.equal(done, false);
  assert.deepEqual(heard, ["a"]);
  assert.equal(await playClipSequence([], async () => true, () => false), false);
});

test("code de livraison dicté, en chiffres, en français ou en wolof", async () => {
  const { codeDigitsFromSpeech } = await import("./spokenCore.ts");
  assert.equal(codeDigitsFromSpeech("4 7 0 2"), "4702");
  assert.equal(codeDigitsFromSpeech("le code c'est 4702"), "4702");
  assert.equal(codeDigitsFromSpeech("quatre sept zéro deux"), "4702");
  assert.equal(codeDigitsFromSpeech("ñeent juróom ñaar tus ñaar"), "4702");
  assert.equal(codeDigitsFromSpeech("juróom benn juróom ñett benn ñaar"), "6812");
  assert.equal(codeDigitsFromSpeech("quatre sept"), null);
  assert.equal(codeDigitsFromSpeech("12345"), null);
  assert.equal(codeDigitsFromSpeech("neent juroom naar tus naar"), "4702");
  assert.equal(codeDigitsFromSpeech("constructor 4702"), "4702");
  assert.equal(codeDigitsFromSpeech("c'est un code 4 7 0"), null);
  assert.equal(codeDigitsFromSpeech("quatre-vingt-trois quatre-vingt-deux"), null);
  assert.equal(codeDigitsFromSpeech("fukk ak ñaar"), null);
  assert.equal(codeDigitsFromSpeech("٤٧٠٢"), null);
});
