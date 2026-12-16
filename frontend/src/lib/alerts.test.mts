import { test } from "node:test";
import assert from "node:assert/strict";
import { buyerStatusChanges, newFarmerOrders, newIds, statusMap } from "./alerts.ts";

test("premier chargement : aucune alerte", () => {
  assert.deepEqual(newIds(null, ["a", "b"]), []);
  assert.deepEqual(newFarmerOrders(null, [{ id: "a", statut: "en_attente", paiement_statut: "escrowe_demo" }]), []);
  assert.deepEqual(buyerStatusChanges(null, [{ id: "a", statut: "confirmee" }]), []);
});

test("agriculteur : seulement les commandes payées apparues depuis", () => {
  const seen = new Set(["old"]);
  const orders = [
    { id: "old", statut: "en_attente", paiement_statut: "escrowe_demo" },
    { id: "paid", statut: "en_attente", paiement_statut: "escrowe_demo" },
    { id: "unpaid", statut: "en_attente", paiement_statut: "non_paye" },
    { id: "legacy", statut: "en_attente", paiement_statut: "legacy" },
    { id: "done", statut: "confirmee", paiement_statut: "escrowe_demo" },
  ];
  assert.deepEqual(newFarmerOrders(seen, orders), ["paid", "legacy"]);
});

test("acheteur : changements de statut utiles, pas les nouvelles commandes", () => {
  const before = statusMap([
    { id: "a", statut: "en_attente" },
    { id: "b", statut: "confirmee" },
    { id: "c", statut: "en_livraison" },
  ]);
  const after = [
    { id: "a", statut: "confirmee" },
    { id: "b", statut: "confirmee" },
    { id: "c", statut: "livree" },
    { id: "new", statut: "en_attente" },
  ];
  assert.deepEqual(buyerStatusChanges(before, after), [
    { id: "a", statut: "confirmee" },
    { id: "c", statut: "livree" },
  ]);
  assert.deepEqual(buyerStatusChanges(statusMap([{ id: "x", statut: "confirmee" }]), [{ id: "x", statut: "en_attente" }]), []);
});

test("livreur : alerte seulement pour une mission portable, et moins de 3 missions en cours", async () => {
  const { driverAlertableMissions } = await import("./alerts.ts");
  const open = [
    { id: "light", quantite: "40" },
    { id: "heavy", quantite: 2000 },
  ];
  assert.deepEqual(driverAlertableMissions(open, 50, 0), ["light"]);
  assert.deepEqual(driverAlertableMissions(open, null, 2), ["light", "heavy"]);
  assert.deepEqual(driverAlertableMissions(open, 5000, 3), []);
});

test("acheteur : sa propre annulation ne sonne pas (une seule fois)", async () => {
  const { markSelfChange, withoutSelfChanges } = await import("./alerts.ts");
  markSelfChange("mine");
  const changes = [
    { id: "mine", statut: "annulee" as const },
    { id: "other", statut: "confirmee" as const },
  ];
  assert.deepEqual(withoutSelfChanges(changes), [{ id: "other", statut: "confirmee" }]);
  assert.deepEqual(withoutSelfChanges(changes).map((c) => c.id), ["mine", "other"]);
});

test("chargements concurrents : seule la dernière réponse compte", async () => {
  const { latestRequestGuard } = await import("./alerts.ts");
  const start = latestRequestGuard();
  const first = start();
  const second = start();
  assert.equal(first(), false);
  assert.equal(second(), true);
});

test("noms de canaux Realtime tous différents, même dans la même milliseconde", async () => {
  const { liveChannelName } = await import("./liveChannel.ts");
  const names = new Set(Array.from({ length: 50 }, () => liveChannelName("live-orders", "u1")));
  assert.equal(names.size, 50);
});
