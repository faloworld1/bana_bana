// Scénarios de la migration 20261215130000 (espace équipe) sur une vraie base Postgres (PGlite).
import { test, before } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { freshDb, as, newUser } from "./db.mjs";

const REPO = fileURLToPath(new URL("../..", import.meta.url));
let db, farmer, buyer, driver, staffer, outsider, product, deliveryId, orderId;

async function rejects(promise, hint) {
  try {
    await promise;
  } catch (err) {
    if (hint) assert.match(`${err.hint ?? ""} ${err.message}`, new RegExp(hint));
    return err;
  }
  assert.fail(`aurait dû échouer (${hint ?? "erreur"})`);
}

/** Commande payée (démo) puis confirmée : crée une mission libre. */
async function confirmedMission(quantity = 10) {
  const created = await as(db, "service",
    `SELECT public.place_order_with_delivery_quote($1,$2,$3,'Dakar',NULL,14.7,-17.4,3500,$4) AS o`,
    [buyer.id, product, quantity, 850 + quantity * 100]);
  const order = created.rows[0].o.id;
  await as(db, "service", `SELECT public.simulate_order_payment($1,$2)`, [buyer.id, order]);
  await as(db, farmer, `SELECT public.confirm_order($1)`, [order]);
  const d = await db.query(`SELECT id FROM public.deliveries WHERE order_id = $1`, [order]);
  return { order, delivery: d.rows[0].id };
}

before(async () => {
  ({ db } = await freshDb(REPO));
  farmer = await newUser(db, "agriculteur");
  buyer = await newUser(db, "acheteur");
  driver = await newUser(db, "livreur");
  staffer = await newUser(db, "acheteur");
  outsider = await newUser(db, "acheteur");
  await db.query(`INSERT INTO public.staff (user_id) VALUES ($1)`, [staffer.id]);
  await as(db, farmer, `INSERT INTO public.farmer_locations (user_id, latitude, longitude) VALUES ($1, 14.6, -17.5)`, [farmer.id]);
  const p = await as(db, farmer,
    `INSERT INTO public.products (user_id, nom, categorie, prix_kg, quantite, localisation, commune)
     VALUES ($1, 'Oignon', 'legumes', 300, 500, 'Thiès', 'Thiès') RETURNING id`, [farmer.id]);
  product = p.rows[0].id;
  await as(db, driver, `INSERT INTO public.driver_vehicles (user_id, type, capacite_kg) VALUES ($1, 'voiture', 400)`, [driver.id]);
  ({ order: orderId, delivery: deliveryId } = await confirmedMission());
});

test("livreur non validé : statut en_attente, aucune mission, acceptation refusée", async () => {
  const s = await as(db, driver, `SELECT public.my_driver_status() AS s`);
  assert.equal(s.rows[0].s, "en_attente");
  await rejects(as(db, driver, `SELECT * FROM public.available_missions()`), "driver_not_verified");
  const direct = await as(db, driver, `SELECT id FROM public.deliveries WHERE statut = 'disponible'`);
  assert.equal(direct.rows.length, 0, "lecture directe des missions libres interdite");
  await rejects(as(db, driver, `SELECT public.accept_delivery($1)`, [deliveryId]), "driver_not_verified");
});

test("même le service ne peut pas confier une mission à un livreur non validé", async () => {
  await rejects(as(db, "service", `UPDATE public.deliveries SET livreur_id = $1 WHERE id = $2`, [driver.id, deliveryId]),
    "driver_not_verified");
});

test("un non-membre ne peut ni lister, ni valider, ni masquer, ni s'ajouter à l'équipe", async () => {
  assert.equal((await as(db, outsider, `SELECT public.is_staff() AS s`)).rows[0].s, false);
  await rejects(as(db, outsider, `SELECT * FROM public.staff_drivers()`), "staff_only");
  await rejects(as(db, driver, `SELECT public.staff_decide_driver($1, 'valide')`, [driver.id]), "staff_only");
  await rejects(as(db, outsider, `SELECT public.staff_set_product_hidden($1, true, 'x')`, [product]), "staff_only");
  await rejects(as(db, outsider, `INSERT INTO public.staff (user_id) VALUES ($1)`, [outsider.id]), "permission denied");
  await rejects(as(db, driver, `INSERT INTO public.driver_verifications (user_id, statut) VALUES ($1, 'valide')`, [driver.id]),
    "permission denied");
  await rejects(as(db, outsider, `SELECT private.driver_is_verified($1)`, [driver.id]), "permission denied");
  // Fonctions d'aide hors du schéma public : pas appelables par l'API (RPC).
  const exposed = await db.query(`SELECT proname FROM pg_proc WHERE pronamespace = 'public'::regnamespace AND proname IN ('can_see_product','product_is_hidden','driver_is_verified','i_am_verified_driver')`);
  assert.deepEqual(exposed.rows, []);
});

test("l'équipe voit le livreur (avec téléphone) et le valide ; il voit et accepte la mission", async () => {
  assert.equal((await as(db, staffer, `SELECT public.is_staff() AS s`)).rows[0].s, true);
  const list = await as(db, staffer, `SELECT * FROM public.staff_drivers()`);
  const row = list.rows.find((r) => r.user_id === driver.id);
  assert.equal(row.statut, "en_attente");
  assert.equal(row.telephone, "+221770000000");
  assert.equal(row.vehicule, "voiture");
  await rejects(as(db, staffer, `SELECT public.staff_decide_driver($1, 'peut-etre')`, [driver.id]), "invalid_decision");
  await rejects(as(db, staffer, `SELECT public.staff_decide_driver($1, 'valide')`, [buyer.id]), "driver_not_found");
  await as(db, staffer, `SELECT public.staff_decide_driver($1, 'valide')`, [driver.id]);
  assert.equal((await as(db, driver, `SELECT public.my_driver_status() AS s`)).rows[0].s, "valide");
  const open = await as(db, driver, `SELECT id FROM public.available_missions()`);
  assert.deepEqual(open.rows.map((r) => r.id), [deliveryId]);
  await as(db, driver, `SELECT public.accept_delivery($1)`, [deliveryId]);
  const mine = await as(db, driver, `SELECT statut, latitude_depart FROM public.deliveries WHERE id = $1`, [deliveryId]);
  assert.equal(mine.rows[0].statut, "acceptee");
  assert.notEqual(mine.rows[0].latitude_depart, null);
});

test("refus : motif obligatoire ; la mission acceptée revient en libre, sans GPS", async () => {
  await rejects(as(db, staffer, `SELECT public.staff_decide_driver($1, 'refuse', '  ')`, [driver.id]), "note_required");
  const r = await as(db, staffer, `SELECT public.staff_decide_driver($1, 'refuse', 'Pièce d''identité absente') AS n`, [driver.id]);
  assert.equal(r.rows[0].n, 1);
  const d = await db.query(`SELECT statut, livreur_id, latitude_depart, latitude_arrivee FROM public.deliveries WHERE id = $1`, [deliveryId]);
  assert.deepEqual(d.rows[0], { statut: "disponible", livreur_id: null, latitude_depart: null, latitude_arrivee: null });
  assert.equal((await as(db, driver, `SELECT public.my_driver_status() AS s`)).rows[0].s, "refuse");
  await rejects(as(db, driver, `SELECT * FROM public.available_missions()`), "driver_not_verified");
  // Revalidé : il retrouve la mission.
  await as(db, staffer, `SELECT public.staff_decide_driver($1, 'valide')`, [driver.id]);
  assert.equal((await as(db, driver, `SELECT id FROM public.available_missions()`)).rows.length, 1);
});

test("refus d'un livreur en route : la mission en cours n'est pas retirée", async () => {
  await as(db, driver, `SELECT public.accept_delivery($1)`, [deliveryId]);
  await as(db, driver, `SELECT public.advance_delivery($1, 'en_cours')`, [deliveryId]);
  const r = await as(db, staffer, `SELECT public.staff_decide_driver($1, 'refuse', 'Plainte client') AS n`, [driver.id]);
  assert.equal(r.rows[0].n, 0);
  const d = await db.query(`SELECT statut, livreur_id FROM public.deliveries WHERE id = $1`, [deliveryId]);
  assert.equal(d.rows[0].statut, "en_cours");
  assert.equal(d.rows[0].livreur_id, driver.id);
  await as(db, staffer, `SELECT public.staff_decide_driver($1, 'valide')`, [driver.id]);
});

test("annonce masquée : invisible du public, visible de l'agriculteur, de l'équipe et de l'acheteur concerné", async () => {
  const count = async (who) =>
    (await as(db, who, `SELECT COUNT(*)::int AS n FROM public.products WHERE id = $1`, [product])).rows[0].n;
  assert.equal(await count("anon"), 1);
  await rejects(as(db, staffer, `SELECT public.staff_set_product_hidden($1, true, '')`, [product]), "note_required");
  await as(db, staffer, `SELECT public.staff_set_product_hidden($1, true, 'Photo trompeuse')`, [product]);
  assert.equal(await count("anon"), 0, "visiteur");
  assert.equal(await count(outsider), 0, "autre acheteur");
  assert.equal(await count(farmer), 1, "agriculteur");
  assert.equal(await count(staffer), 1, "équipe");
  assert.equal(await count(buyer), 1, "acheteur qui a déjà commandé");
  assert.equal(await count(driver), 1, "livreur de la commande");
  const motif = await as(db, farmer, `SELECT motif FROM public.product_moderation WHERE product_id = $1`, [product]);
  assert.equal(motif.rows[0].motif, "Photo trompeuse");
  assert.equal((await as(db, outsider, `SELECT product_id, motif FROM public.product_moderation`)).rows.length, 0);
  await rejects(as(db, farmer, `DELETE FROM public.product_moderation WHERE product_id = $1`, [product]), "permission denied");
  await as(db, staffer, `SELECT public.staff_set_product_hidden($1, false)`, [product]);
  assert.equal(await count("anon"), 1);
});

test("le flux complet marche toujours : code de livraison, séquestre libéré", async () => {
  const code = await db.query(`SELECT code FROM public.delivery_codes WHERE order_id = $1`, [orderId]);
  const done = await as(db, driver, `SELECT public.advance_delivery($1, 'terminee', $2) AS r`, [deliveryId, code.rows[0].code.trim()]);
  assert.equal(done.rows[0].r, "completed");
  const o = await db.query(`SELECT statut, paiement_statut FROM public.orders WHERE id = $1`, [orderId]);
  assert.deepEqual(o.rows[0], { statut: "livree", paiement_statut: "libere_demo" });
});

test("aucune information sur une mission pour un livreur non validé (pas d'oracle)", async () => {
  const newcomer = await newUser(db, "livreur");
  await as(db, newcomer, `INSERT INTO public.driver_vehicles (user_id, type, capacite_kg) VALUES ($1, 'tiak_tiak', 50)`, [newcomer.id]);
  await rejects(as(db, newcomer, `SELECT public.accept_delivery($1)`, [crypto.randomUUID()]), "driver_not_verified");
});

test("un membre de l'équipe ne valide pas son propre compte livreur", async () => {
  const staffDriver = await newUser(db, "livreur");
  await db.query(`INSERT INTO public.staff (user_id) VALUES ($1)`, [staffDriver.id]);
  await rejects(as(db, staffDriver, `SELECT public.staff_decide_driver($1, 'valide')`, [staffDriver.id]), "self_decision");
  await as(db, staffer, `SELECT public.staff_decide_driver($1, 'valide')`, [staffDriver.id]);
});

test("annonce masquée : ni suppression, ni commande, ni confirmation (même par le serveur)", async () => {
  const pending = (await as(db, "service",
    `SELECT public.place_order_with_delivery_quote($1,$2,2,'Dakar',NULL,14.7,-17.4,3500,1050) AS o`,
    [buyer.id, product])).rows[0].o.id;
  await as(db, "service", `SELECT public.simulate_order_payment($1,$2)`, [buyer.id, pending]);
  await as(db, staffer, `SELECT public.staff_set_product_hidden($1, true, 'Contrôle')`, [product]);
  await rejects(as(db, "service",
    `SELECT public.place_order_with_delivery_quote($1,$2,1,'Dakar',NULL,14.7,-17.4,3500,950)`, [buyer.id, product]),
    "product_hidden");
  await rejects(as(db, farmer, `SELECT public.confirm_order($1)`, [pending]), "product_hidden");
  const del = await as(db, farmer, `DELETE FROM public.products WHERE id = $1 RETURNING id`, [product]);
  assert.equal(del.rows.length, 0, "suppression d'une annonce masquée refusée");
  assert.equal((await db.query(`SELECT COUNT(*)::int AS n FROM public.product_moderation WHERE product_id = $1`, [product])).rows[0].n, 1);
  await as(db, staffer, `SELECT public.staff_set_product_hidden($1, false)`, [product]);
  await as(db, farmer, `SELECT public.confirm_order($1)`, [pending]);
});

test("livreur refusé avec livraisons : l'équipe les annule (remboursement, stock rendu si pas encore pris)", async () => {
  const d2 = await newUser(db, "livreur");
  await db.query(`INSERT INTO public.driver_verifications (user_id, statut) VALUES ($1, 'valide')`, [d2.id]);
  await as(db, d2, `INSERT INTO public.driver_vehicles (user_id, type, capacite_kg) VALUES ($1, 'voiture', 400)`, [d2.id]);
  const onTheRoad = await confirmedMission(5);
  await as(db, d2, `SELECT public.accept_delivery($1)`, [onTheRoad.delivery]);
  await as(db, d2, `SELECT public.advance_delivery($1, 'en_cours')`, [onTheRoad.delivery]);
  const stockBefore = (await db.query(`SELECT quantite::float AS q FROM public.products WHERE id = $1`, [product])).rows[0].q;

  // Encore validé : refusé (il pourrait reprendre aussitôt la même mission).
  await rejects(as(db, staffer, `SELECT public.staff_cancel_driver_missions($1)`, [d2.id]), "refuse_first");
  await rejects(as(db, outsider, `SELECT public.staff_cancel_driver_missions($1)`, [d2.id]), "staff_only");
  await as(db, staffer, `SELECT public.staff_decide_driver($1, 'refuse', 'Injoignable')`, [d2.id]);
  // Refusé, il garde sa livraison en route (il a la marchandise) tant que l'équipe ne l'annule pas.
  assert.equal((await db.query(`SELECT statut FROM public.deliveries WHERE id = $1`, [onTheRoad.delivery])).rows[0].statut, "en_cours");

  const n = await as(db, staffer, `SELECT public.staff_cancel_driver_missions($1) AS n`, [d2.id]);
  assert.equal(n.rows[0].n, 1);
  const o = await db.query(`SELECT statut, paiement_statut FROM public.orders WHERE id = $1`, [onTheRoad.order]);
  assert.deepEqual(o.rows[0], { statut: "annulee", paiement_statut: "rembourse_demo" });
  assert.equal((await db.query(`SELECT statut FROM public.deliveries WHERE id = $1`, [onTheRoad.delivery])).rows[0].statut, "annulee");
  // Marchandise déjà prise : le stock n'est pas rendu.
  assert.equal((await db.query(`SELECT quantite::float AS q FROM public.products WHERE id = $1`, [product])).rows[0].q, stockBefore);
  // L'ancien livreur ne peut plus rien en faire.
  await rejects(as(db, d2, `SELECT public.advance_delivery($1, 'terminee', '0000')`, [onTheRoad.delivery]));
});

test("un membre de l'équipe ne démasque pas sa propre annonce", async () => {
  const staffFarmer = await newUser(db, "agriculteur");
  await db.query(`INSERT INTO public.staff (user_id) VALUES ($1)`, [staffFarmer.id]);
  const p = await as(db, staffFarmer,
    `INSERT INTO public.products (user_id, nom, categorie, prix_kg, quantite, localisation, commune)
     VALUES ($1, 'Mil', 'cereales', 250, 10, 'Kaolack', 'Kaolack') RETURNING id`, [staffFarmer.id]);
  await as(db, staffer, `SELECT public.staff_set_product_hidden($1, true, 'Doublon')`, [p.rows[0].id]);
  await rejects(as(db, staffFarmer, `SELECT public.staff_set_product_hidden($1, false)`, [p.rows[0].id]), "self_decision");
});

test("migration : les livreurs qui travaillaient déjà sont validés d'office, pas les nouveaux", async () => {
  const { db: old } = await freshDb(REPO, { upTo: "20261210180000" });
  const f = await newUser(old, "agriculteur");
  const b = await newUser(old, "acheteur");
  const active = await newUser(old, "livreur");
  const fresh = await newUser(old, "livreur");
  await as(old, f, `INSERT INTO public.farmer_locations (user_id, latitude, longitude) VALUES ($1, 14.6, -17.5)`, [f.id]);
  await as(old, active, `INSERT INTO public.driver_vehicles (user_id, type, capacite_kg) VALUES ($1, 'voiture', 400)`, [active.id]);
  const p = (await as(old, f, `INSERT INTO public.products (user_id, nom, categorie, prix_kg, quantite, localisation, commune)
     VALUES ($1, 'Mangue', 'fruits', 400, 50, 'Ziguinchor', 'Ziguinchor') RETURNING id`, [f.id])).rows[0].id;
  const o = (await as(old, "service",
    `SELECT public.place_order_with_delivery_quote($1,$2,5,'Dakar',NULL,14.7,-17.4,3500,1350) AS o`, [b.id, p])).rows[0].o.id;
  await as(old, "service", `SELECT public.simulate_order_payment($1,$2)`, [b.id, o]);
  await as(old, f, `SELECT public.confirm_order($1)`, [o]);
  const d = (await old.query(`SELECT id FROM public.deliveries WHERE order_id = $1`, [o])).rows[0].id;
  await as(old, active, `SELECT public.accept_delivery($1)`, [d]);

  await old.exec(fs.readFileSync(path.join(REPO, "supabase/migrations/20261215130000_staff_and_moderation.sql"), "utf8"));
  assert.equal((await as(old, active, `SELECT public.my_driver_status() AS s`)).rows[0].s, "valide");
  assert.equal((await as(old, fresh, `SELECT public.my_driver_status() AS s`)).rows[0].s, "en_attente");
  // Il garde sa mission et peut la mener à terme.
  await as(old, active, `SELECT public.advance_delivery($1, 'en_cours')`, [d]);
});
