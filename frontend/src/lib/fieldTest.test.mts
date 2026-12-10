import { test } from "node:test";
import assert from "node:assert/strict";
import { dictationOutcome, elapsedSeconds } from "./fieldTest.ts";

test("valeur dictée puis corrigée, gardée, ou jamais dictée", () => {
  assert.deepEqual(dictationOutcome({ prix: 800, quantite: 20 }, { prix: 800, quantite: 25 }), {
    prix_dicte: true, prix_corrige: false, quantite_dictee: true, quantite_corrigee: true,
  });
  assert.deepEqual(dictationOutcome({ prix: null, quantite: null }, { prix: 500, quantite: 10 }), {
    prix_dicte: false, prix_corrige: null, quantite_dictee: false, quantite_corrigee: null,
  });
  // 160 dërëm compris 800 F puis publié 800 F : pas une correction.
  assert.equal(dictationOutcome({ prix: 800, quantite: null }, { prix: 800.001, quantite: 3 }).prix_corrige, false);
});

test("durée bornée", () => {
  assert.equal(elapsedSeconds(1000, 61_400), 60);
  assert.equal(elapsedSeconds(5000, 1000), 0);
  assert.equal(elapsedSeconds(0, 10 ** 9), 7200);
});
