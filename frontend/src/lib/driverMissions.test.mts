import { test } from "node:test";
import assert from "node:assert/strict";
import { missionFromRow, rpcErrorKey } from "./driverMissions.ts";

test("erreurs SQL du livreur → message simple", () => {
  assert.equal(rpcErrorKey({ hint: "vehicle_missing", message: "x" }), "vehicleMissing");
  assert.equal(rpcErrorKey({ hint: "vehicle_too_small" }), "vehicleTooSmall");
  assert.equal(rpcErrorKey({ hint: "too_many_missions" }), "driverTooManyMissions");
  assert.equal(rpcErrorKey({ hint: "driver_not_verified" }), "driverPendingText");
  assert.equal(rpcErrorKey({ message: "Cette mission n’est plus disponible" }), "driverMissionTaken");
  assert.equal(rpcErrorKey({ message: "permission denied for table orders" }), "driverActionFailed");
});

test("mission libre : poids et frais en nombres, pas de livreur", () => {
  const mission = missionFromRow({
    id: "m1", statut: "disponible", adresse_depart: "Thiès", adresse_arrivee: "Dakar",
    vehicule_requis: "voiture", created_at: "2026-12-10T10:00:00Z",
    quantite: "120.50", frais_livraison_xof: "6500", produit_nom: "Oignon", produit_commune: "Thiès",
  });
  assert.equal(mission.order?.quantite, 120.5);
  assert.equal(mission.order?.frais_livraison_xof, 6500);
  assert.equal(mission.livreur_id, null);
  assert.equal(mission.order?.product?.nom, "Oignon");
});

test("lien d'appel : chiffres seulement, numéro trop court refusé", async () => {
  const { telHref } = await import("./driverMissions.ts");
  assert.equal(telHref("+221 77 123 45 67"), "tel:+221771234567");
  assert.equal(telHref("77-123-45-67"), "tel:771234567");
  assert.equal(telHref("12+34 5678"), "tel:12345678");
  assert.equal(telHref("123"), null);
  assert.equal(telHref(null), null);
  assert.equal(telHref("javascript:alert(1)"), null);
});

test("mission dite en wolof : tous les clips sont dans le catalogue", async () => {
  const { missionPhrase, missionFromRow } = await import("./driverMissions.ts");
  const { wolofClipCatalog } = await import("./spoken.ts");
  const catalog = new Set(wolofClipCatalog().map((entry) => entry.id));
  const mission = missionFromRow({
    id: "m1", statut: "disponible", adresse_depart: null, adresse_arrivee: null, vehicule_requis: "tiak_tiak",
    created_at: "", quantite: "25.4", frais_livraison_xof: "3000", produit_nom: "Tomates", produit_commune: null,
  });
  const phrase = missionPhrase(mission, "wo");
  assert.ok(phrase.clips, "la phrase doit pouvoir être dite");
  for (const id of phrase.clips) assert.ok(catalog.has(id), `clip manquant au catalogue : ${id}`);
  assert.match(missionPhrase(mission, "fr").text, /25 kg/);
  const noFee = missionFromRow({ ...mission, id: "m3", quantite: "0.4", frais_livraison_xof: null } as never);
  assert.match(missionPhrase(noFee, "fr").text, /0\.4 kg\.$/);
  assert.equal(missionPhrase(noFee, "wo").clips, null);
  // Produit inconnu : affiché, mais pas de clips (on ne lit pas un mot inconnu avec des clips).
  const unknown = missionFromRow({ ...mission, id: "m2", produit_nom: "Fonio bio" } as never);
  assert.equal(missionPhrase(unknown, "wo").clips, null);
});
