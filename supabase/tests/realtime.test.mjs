// Migration 20261216090000 : commandes diffusées par Realtime, sans lecture anonyme.
import { test } from "node:test";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import { freshDb, as, newUser } from "./db.mjs";

const REPO = fileURLToPath(new URL("../..", import.meta.url));

test("orders, deliveries et messages sont publiés ; orders illisible pour un visiteur", async () => {
  const { db } = await freshDb(REPO);
  const published = await db.query(
    `SELECT tablename FROM pg_publication_tables WHERE pubname = 'supabase_realtime' ORDER BY tablename`
  );
  assert.deepEqual(published.rows.map((r) => r.tablename), ["deliveries", "messages", "orders"]);
  await assert.rejects(as(db, "anon", `SELECT id FROM public.orders`), /permission denied/);
  // La migration peut être rejouée sans erreur.
  const fs = await import("node:fs");
  await db.exec(fs.readFileSync(`${REPO}/supabase/migrations/20261216090000_orders_realtime.sql`, "utf8"));
});

test("ce que Realtime enverra : chaque rôle ne lit que ses commandes", async () => {
  const { db } = await freshDb(REPO);
  const farmer = await newUser(db, "agriculteur");
  const otherFarmer = await newUser(db, "agriculteur");
  const buyer = await newUser(db, "acheteur");
  const otherBuyer = await newUser(db, "acheteur");
  const driver = await newUser(db, "livreur");
  const idleDriver = await newUser(db, "livreur");
  const pendingDriver = await newUser(db, "livreur");
  const staffer = await newUser(db, "acheteur");
  await db.query(`INSERT INTO public.staff (user_id) VALUES ($1)`, [staffer.id]);
  for (const d of [driver, idleDriver]) {
    await db.query(`INSERT INTO public.driver_verifications (user_id, statut) VALUES ($1, 'valide')`, [d.id]);
    await as(db, d, `INSERT INTO public.driver_vehicles (user_id, type, capacite_kg) VALUES ($1, 'voiture', 400)`, [d.id]);
  }
  await as(db, farmer, `INSERT INTO public.farmer_locations (user_id, latitude, longitude) VALUES ($1, 14.6, -17.5)`, [farmer.id]);
  const product = (await as(db, farmer, `INSERT INTO public.products (user_id, nom, categorie, prix_kg, quantite, localisation, commune)
    VALUES ($1, 'Oignon', 'legumes', 300, 100, 'Thiès', 'Thiès') RETURNING id`, [farmer.id])).rows[0].id;
  const place = async (qty) => {
    const o = (await as(db, "service",
      `SELECT public.place_order_with_delivery_quote($1,$2,$3,'Dakar',NULL,14.7,-17.4,3500,$4) AS o`,
      [buyer.id, product, qty, 850 + qty * 100])).rows[0].o.id;
    await as(db, "service", `SELECT public.simulate_order_payment($1,$2)`, [buyer.id, o]);
    return o;
  };
  const taken = await place(2);
  const free = await place(3);
  for (const o of [taken, free]) await as(db, farmer, `SELECT public.confirm_order($1)`, [o]);
  const d = (await db.query(`SELECT id FROM public.deliveries WHERE order_id = $1`, [taken])).rows[0].id;
  await as(db, driver, `SELECT public.accept_delivery($1)`, [d]);
  // Annonce masquée ensuite : l'agriculteur et l'acheteur voient toujours leurs commandes.
  await as(db, staffer, `SELECT public.staff_set_product_hidden($1, true, 'Contrôle')`, [product]);

  const ids = async (who) =>
    (await as(db, who, `SELECT id FROM public.orders ORDER BY created_at`)).rows.map((r) => r.id).sort();
  const both = [taken, free].sort();
  assert.deepEqual(await ids(buyer), both);
  assert.deepEqual(await ids(farmer), both);
  assert.deepEqual(await ids(driver), [taken]);
  assert.deepEqual(await ids(idleDriver), []);
  assert.deepEqual(await ids(pendingDriver), []);
  assert.deepEqual(await ids(otherBuyer), []);
  assert.deepEqual(await ids(otherFarmer), []);
});
