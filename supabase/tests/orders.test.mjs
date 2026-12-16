// Scénarios de la migration 20261215140000 (cycle de vie des commandes) sur Postgres (PGlite).
import { test, before } from "node:test";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import { freshDb, as, newUser } from "./db.mjs";

const REPO = fileURLToPath(new URL("../..", import.meta.url));
let db, farmer, buyer, other, driver, staffer, product;

async function rejects(promise, hint) {
  try {
    await promise;
  } catch (err) {
    if (hint) assert.match(`${err.hint ?? ""} ${err.message}`, new RegExp(hint));
    return err;
  }
  assert.fail(`aurait dû échouer (${hint ?? "erreur"})`);
}

async function order(quantity = 10, { pay = true, by = buyer } = {}) {
  const created = await as(db, "service",
    `SELECT public.place_order_with_delivery_quote($1,$2,$3,'Dakar',NULL,14.7,-17.4,3500,$4) AS o`,
    [by.id, product, quantity, Math.round(500 + 350 + quantity * 100)]);
  const id = created.rows[0].o.id;
  if (pay) await as(db, "service", `SELECT public.simulate_order_payment($1,$2)`, [by.id, id]);
  return id;
}
// Vieillit les livraisons de ces commandes (création et dernière remise en libre).
async function ageDeliveries(orderIds, hours) {
  await db.query(`ALTER TABLE public.deliveries DISABLE TRIGGER deliveries_updated_at`);
  await db.query(`UPDATE public.deliveries SET created_at = NOW() - make_interval(hours => $2),
    updated_at = NOW() - make_interval(hours => $2) WHERE order_id = ANY($1::uuid[])`, [orderIds, hours]);
  await db.query(`ALTER TABLE public.deliveries ENABLE TRIGGER deliveries_updated_at`);
}
const stock = async () => (await db.query(`SELECT quantite::float AS q, statut FROM public.products WHERE id = $1`, [product])).rows[0];
const orderRow = async (id) => (await db.query(`SELECT statut, paiement_statut FROM public.orders WHERE id = $1`, [id])).rows[0];

before(async () => {
  ({ db } = await freshDb(REPO));
  farmer = await newUser(db, "agriculteur");
  buyer = await newUser(db, "acheteur");
  other = await newUser(db, "acheteur");
  driver = await newUser(db, "livreur");
  staffer = await newUser(db, "acheteur");
  await db.query(`INSERT INTO public.staff (user_id) VALUES ($1)`, [staffer.id]);
  await db.query(`INSERT INTO public.driver_verifications (user_id, statut) VALUES ($1, 'valide')`, [driver.id]);
  await as(db, driver, `INSERT INTO public.driver_vehicles (user_id, type, capacite_kg) VALUES ($1, 'voiture', 400)`, [driver.id]);
  await as(db, farmer, `INSERT INTO public.farmer_locations (user_id, latitude, longitude) VALUES ($1, 14.6, -17.5)`, [farmer.id]);
  const p = await as(db, farmer,
    `INSERT INTO public.products (user_id, nom, categorie, prix_kg, quantite, localisation, commune)
     VALUES ($1, 'Oignon', 'legumes', 300, 100, 'Thiès', 'Thiès') RETURNING id`, [farmer.id]);
  product = p.rows[0].id;
});

test("téléphone : normalisé à l'inscription et à la modification, invalide refusé", async () => {
  const u = await newUser(db, "acheteur", { telephone: "77 123 45 67" });
  assert.equal((await db.query(`SELECT telephone FROM public.users WHERE id = $1`, [u.id])).rows[0].telephone, "+221771234567");
  await as(db, u, `UPDATE public.users SET telephone = '0022178 000 00 00' WHERE id = $1`, [u.id]);
  assert.equal((await db.query(`SELECT telephone FROM public.users WHERE id = $1`, [u.id])).rows[0].telephone, "+221780000000");
  await rejects(as(db, u, `UPDATE public.users SET telephone = '06 12 34 56 78' WHERE id = $1`, [u.id]), "invalid_phone");
  await as(db, u, `UPDATE public.users SET telephone = '  ' WHERE id = $1`, [u.id]);
  assert.equal((await db.query(`SELECT telephone FROM public.users WHERE id = $1`, [u.id])).rows[0].telephone, null);
  await rejects(newUser(db, "livreur", { telephone: "12345" }), "invalid_phone");
  // Ancien numéro invalide (antérieur à la migration) : le reste du profil reste modifiable.
  await db.query(`ALTER TABLE public.users DISABLE TRIGGER users_normalize_phone`);
  await db.query(`UPDATE public.users SET telephone = '06 12' WHERE id = $1`, [u.id]);
  await db.query(`ALTER TABLE public.users ENABLE TRIGGER users_normalize_phone`);
  await as(db, u, `UPDATE public.users SET nom = 'Awa', commune = 'Thiès' WHERE id = $1`, [u.id]);
  assert.equal((await db.query(`SELECT telephone FROM public.users WHERE id = $1`, [u.id])).rows[0].telephone, "06 12");
  // Blancs collés (insécable, tabulation) acceptés comme des espaces, comme dans lib/phone.ts.
  await as(db, u, `UPDATE public.users SET telephone = $2 WHERE id = $1`, [u.id, "77\u00a0123\t45 67"]);
  assert.equal((await db.query(`SELECT telephone FROM public.users WHERE id = $1`, [u.id])).rows[0].telephone, "+221771234567");
  // Livreur et agriculteur ne peuvent pas effacer leur numéro.
  await rejects(as(db, farmer, `UPDATE public.users SET telephone = NULL WHERE id = $1`, [farmer.id]), "phone_required");
  await rejects(as(db, driver, `UPDATE public.users SET telephone = '' WHERE id = $1`, [driver.id]), "phone_required");
  const same = await db.query(`SELECT public.try_normalize_sn_phone(x) AS v FROM unnest(ARRAY['+221 33 821 00 00','79 123 45 67','abc']) x`);
  assert.deepEqual(same.rows.map((r) => r.v), ["+221338210000", null, null]);
});

test("annulation par l'acheteur : avant confirmation seulement, et seulement la sienne", async () => {
  const id = await order();
  await rejects(as(db, other, `SELECT public.cancel_order($1)`, [id]), "not_cancellable");
  await as(db, buyer, `SELECT public.cancel_order($1)`, [id]);
  assert.deepEqual(await orderRow(id), { statut: "annulee", paiement_statut: "rembourse_demo" });
  await rejects(as(db, buyer, `SELECT public.cancel_order($1)`, [id]), "not_cancellable");
  const confirmed = await order();
  await as(db, farmer, `SELECT public.confirm_order($1)`, [confirmed]);
  await rejects(as(db, buyer, `SELECT public.cancel_order($1)`, [confirmed]), "not_cancellable");
  await as(db, buyer, `UPDATE public.orders SET statut = 'annulee' WHERE id = $1`, [confirmed]).then(
    () => assert.fail("écriture directe interdite"), (e) => assert.match(e.message, /permission denied/));
  // Remet le stock pour la suite : on annule par les délais plus bas.
  await ageDeliveries([confirmed], 73);
  await as(db, "service", `SELECT public.expire_stale_orders()`);
});

test("délais : 48 h sans réponse, 72 h sans livreur (stock rendu), le reste intact", async () => {
  const before = await stock();
  const stalePending = await order(5);
  const freshPending = await order(5);
  await db.query(`UPDATE public.orders SET created_at = NOW() - INTERVAL '49 hours' WHERE id = $1`, [stalePending]);

  const noDriver = await order(40);
  await as(db, farmer, `SELECT public.confirm_order($1)`, [noDriver]);
  const taken = await order(10);
  await as(db, farmer, `SELECT public.confirm_order($1)`, [taken]);
  const takenDelivery = (await db.query(`SELECT id FROM public.deliveries WHERE order_id = $1`, [taken])).rows[0].id;
  await as(db, driver, `SELECT public.accept_delivery($1)`, [takenDelivery]);
  await ageDeliveries([noDriver, taken], 73);
  assert.equal((await stock()).q, before.q - 50);

  await rejects(as(db, buyer, `SELECT public.expire_stale_orders()`), "permission denied");
  await rejects(as(db, buyer, `SELECT public.staff_expire_stale_orders()`), "staff_only");
  const r = await as(db, staffer, `SELECT public.staff_expire_stale_orders() AS r`);
  assert.deepEqual(r.rows[0].r, { sans_reponse: 1, sans_livreur: 1 });

  assert.deepEqual(await orderRow(stalePending), { statut: "annulee", paiement_statut: "rembourse_demo" });
  assert.equal((await orderRow(freshPending)).statut, "en_attente");
  assert.deepEqual(await orderRow(noDriver), { statut: "annulee", paiement_statut: "rembourse_demo" });
  assert.equal((await db.query(`SELECT statut FROM public.deliveries WHERE order_id = $1`, [noDriver])).rows[0].statut, "annulee");
  assert.equal((await orderRow(taken)).statut, "confirmee");
  assert.equal((await stock()).q, before.q - 10, "stock de la commande sans livreur rendu");
  // Une deuxième passe ne change rien.
  assert.deepEqual((await as(db, "service", `SELECT public.expire_stale_orders() AS r`)).rows[0].r, { sans_reponse: 0, sans_livreur: 0 });
});

test("stock épuisé puis rendu : l'annonce redevient disponible", async () => {
  const { q } = await stock();
  const all = await order(q);
  await as(db, farmer, `SELECT public.confirm_order($1)`, [all]);
  assert.deepEqual(await stock(), { q: 0, statut: "epuise" });
  await ageDeliveries([all], 73);
  await as(db, "service", `SELECT public.expire_stale_orders()`);
  assert.deepEqual(await stock(), { q, statut: "disponible" });
});

test("litige : après livraison, dans les 72 h, une fois ; l'équipe le résout", async () => {
  const id = await order(2);
  await rejects(as(db, buyer, `SELECT public.report_order_issue($1, 'qualite')`, [id]), "not_delivered");
  await as(db, farmer, `SELECT public.confirm_order($1)`, [id]);
  const delivery = (await db.query(`SELECT id FROM public.deliveries WHERE order_id = $1`, [id])).rows[0].id;
  await as(db, driver, `SELECT public.accept_delivery($1)`, [delivery]);
  await as(db, driver, `SELECT public.advance_delivery($1, 'en_cours')`, [delivery]);
  const code = (await db.query(`SELECT code FROM public.delivery_codes WHERE order_id = $1`, [id])).rows[0].code.trim();
  await as(db, driver, `SELECT public.advance_delivery($1, 'terminee', $2)`, [delivery, code]);

  await rejects(as(db, other, `SELECT public.report_order_issue($1, 'qualite')`, [id]), "not_delivered");
  await rejects(as(db, buyer, `SELECT public.report_order_issue($1, 'vol')`, [id]), "invalid_reason");
  await as(db, buyer, `SELECT public.report_order_issue($1, 'qualite', 'Oignons abîmés')`, [id]);
  await rejects(as(db, buyer, `SELECT public.report_order_issue($1, 'quantite')`, [id]), "already_reported");
  await rejects(as(db, buyer, `INSERT INTO public.order_issues (order_id, acheteur_id, motif) VALUES ($1, $2, 'autre')`, [id, buyer.id]),
    "permission denied");

  const seen = async (who) => (await as(db, who, `SELECT motif, statut FROM public.order_issues WHERE order_id = $1`, [id])).rows.length;
  assert.equal(await seen(buyer), 1);
  assert.equal(await seen(farmer), 1);
  assert.equal(await seen(other), 0);

  await rejects(as(db, buyer, `SELECT * FROM public.staff_issues()`), "staff_only");
  const list = await as(db, staffer, `SELECT * FROM public.staff_issues()`);
  const row = list.rows.find((r) => r.order_id === id);
  assert.equal(row.description, "Oignons abîmés");
  assert.equal(row.livreur_telephone, "+221770000000");
  await rejects(as(db, staffer, `SELECT public.staff_resolve_issue($1, '')`, [id]), "note_required");
  await as(db, staffer, `SELECT public.staff_resolve_issue($1, 'Remise de 500 F convenue')`, [id]);
  await rejects(as(db, staffer, `SELECT public.staff_resolve_issue($1, 'encore')`, [id]), "issue_not_found");
  const done = await as(db, buyer, `SELECT statut, resolution FROM public.order_issues WHERE order_id = $1`, [id]);
  assert.deepEqual(done.rows[0], { statut: "resolu", resolution: "Remise de 500 F convenue" });

  // Délai dépassé.
  const late = await order(1);
  await as(db, farmer, `SELECT public.confirm_order($1)`, [late]);
  const d2 = (await db.query(`SELECT id FROM public.deliveries WHERE order_id = $1`, [late])).rows[0].id;
  await as(db, driver, `SELECT public.accept_delivery($1)`, [d2]);
  await as(db, driver, `SELECT public.advance_delivery($1, 'en_cours')`, [d2]);
  const code2 = (await db.query(`SELECT code FROM public.delivery_codes WHERE order_id = $1`, [late])).rows[0].code.trim();
  await as(db, driver, `SELECT public.advance_delivery($1, 'terminee', $2)`, [d2, code2]);
  await db.query(`UPDATE public.deliveries SET date_livraison = NOW() - INTERVAL '73 hours' WHERE id = $1`, [d2]);
  await rejects(as(db, buyer, `SELECT public.report_order_issue($1, 'quantite')`, [late]), "too_late");
});

test("délais : une mission rendue par un livreur refusé repart pour 72 h", async () => {
  const id = await order(3);
  await as(db, farmer, `SELECT public.confirm_order($1)`, [id]);
  const d = (await db.query(`SELECT id FROM public.deliveries WHERE order_id = $1`, [id])).rows[0].id;
  const late = await newUser(db, "livreur");
  await db.query(`INSERT INTO public.driver_verifications (user_id, statut) VALUES ($1, 'valide')`, [late.id]);
  await as(db, late, `INSERT INTO public.driver_vehicles (user_id, type, capacite_kg) VALUES ($1, 'voiture', 400)`, [late.id]);
  await as(db, late, `SELECT public.accept_delivery($1)`, [d]);
  await db.query(`ALTER TABLE public.deliveries DISABLE TRIGGER deliveries_updated_at`);
  await db.query(`UPDATE public.deliveries SET created_at = NOW() - INTERVAL '80 hours', updated_at = NOW() - INTERVAL '80 hours' WHERE id = $1`, [d]);
  await db.query(`ALTER TABLE public.deliveries ENABLE TRIGGER deliveries_updated_at`);
  await as(db, staffer, `SELECT public.staff_decide_driver($1, 'refuse', 'Papiers')`, [late.id]);
  await as(db, "service", `SELECT public.expire_stale_orders()`);
  assert.equal((await orderRow(id)).statut, "confirmee", "mission reproposée, pas annulée");
});

test("délais : une commande en erreur n'empêche pas d'annuler les autres", async () => {
  const blocked = await order(2);
  await as(db, farmer, `SELECT public.confirm_order($1)`, [blocked]);
  const pending = await order(1);
  await db.query(`UPDATE public.orders SET created_at = NOW() - INTERVAL '49 hours' WHERE id = $1`, [pending]);
  await ageDeliveries([blocked], 73);
  // Stock gonflé au maximum par l'agriculteur : le rendre ne déborde pas.
  const { q } = await stock();
  await as(db, farmer, `UPDATE public.products SET quantite = 99999999.99 WHERE id = $1`, [product]);
  const r = await as(db, "service", `SELECT public.expire_stale_orders() AS r`);
  assert.deepEqual(r.rows[0].r, { sans_reponse: 1, sans_livreur: 1 });
  assert.equal((await stock()).q, 99999999.99);
  await as(db, farmer, `UPDATE public.products SET quantite = $2 WHERE id = $1`, [product, q]);
});

test("litige : livraison ancienne sans date, et membre de l'équipe concerné", async () => {
  const id = await order(1);
  await as(db, farmer, `SELECT public.confirm_order($1)`, [id]);
  const d = (await db.query(`SELECT id FROM public.deliveries WHERE order_id = $1`, [id])).rows[0].id;
  await as(db, driver, `SELECT public.accept_delivery($1)`, [d]);
  await as(db, driver, `SELECT public.advance_delivery($1, 'en_cours')`, [d]);
  const code = (await db.query(`SELECT code FROM public.delivery_codes WHERE order_id = $1`, [id])).rows[0].code.trim();
  await as(db, driver, `SELECT public.advance_delivery($1, 'terminee', $2)`, [d, code]);
  await db.query(`UPDATE public.deliveries SET date_livraison = NULL WHERE id = $1`, [d]);
  await db.query(`ALTER TABLE public.orders DISABLE TRIGGER USER`);
  await db.query(`UPDATE public.orders SET updated_at = NOW() - INTERVAL '100 hours' WHERE id = $1`, [id]);
  await db.query(`ALTER TABLE public.orders ENABLE TRIGGER USER`);
  await rejects(as(db, buyer, `SELECT public.report_order_issue($1, 'autre')`, [id]), "too_late");
  // Livraison récente sans date : le repli sur la commande autorise le signalement.
  await db.query(`UPDATE public.orders SET updated_at = NOW() WHERE id = $1`, [id]);
  await as(db, buyer, `SELECT public.report_order_issue($1, 'autre')`, [id]);
  // Le livreur, s'il est aussi de l'équipe, ne clôt pas ce litige.
  await db.query(`INSERT INTO public.staff (user_id) VALUES ($1)`, [driver.id]);
  await rejects(as(db, driver, `SELECT public.staff_resolve_issue($1, 'Rien')`, [id]), "self_decision");
  await db.query(`DELETE FROM public.staff WHERE user_id = $1`, [driver.id]);
});

test("droits sur les litiges : colonnes internes illisibles, visiteurs refusés", async () => {
  await rejects(as(db, buyer, `SELECT acheteur_id FROM public.order_issues`), "permission denied");
  await rejects(as(db, farmer, `SELECT resolu_par FROM public.order_issues`), "permission denied");
  await rejects(as(db, "anon", `SELECT order_id FROM public.order_issues`), "permission denied");
});
