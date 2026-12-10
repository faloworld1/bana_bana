import { test } from "node:test";
import assert from "node:assert/strict";
import { missionFromRow, rpcErrorKey } from "./driverMissions.ts";

test("erreurs SQL du livreur → message simple", () => {
  assert.equal(rpcErrorKey({ hint: "vehicle_missing", message: "x" }), "vehicleMissing");
  assert.equal(rpcErrorKey({ hint: "vehicle_too_small" }), "vehicleTooSmall");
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
