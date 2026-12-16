import { test } from "node:test";
import assert from "node:assert/strict";
import { afterAuthPath, safeReturnPath, withReturnPath } from "./returnPath.ts";

test("adresse de retour : seulement un chemin du site", () => {
  assert.equal(safeReturnPath("/acheteur/produit/abc"), "/acheteur/produit/abc");
  assert.equal(safeReturnPath("/acheteur?categorie=fruits"), "/acheteur?categorie=fruits");
  for (const bad of [
    null,
    undefined,
    "",
    "acheteur",
    "//evil.example",
    "/\\evil.example",
    "/\t/evil.example",
    "/\n/evil.example",
    "https://evil.example",
    "javascript:alert(1)",
    "/" + "a".repeat(600),
  ]) {
    assert.equal(safeReturnPath(bad), null, `refusé : ${JSON.stringify(bad)}`);
  }
});

test("adresse de retour : jamais vers la connexion ou l'inscription (boucle)", () => {
  assert.equal(safeReturnPath("/auth/login"), null);
  assert.equal(safeReturnPath("/auth/register?role=acheteur"), null);
  assert.equal(safeReturnPath("/"), null);
});

test("lien de connexion ou d'inscription avec l'adresse de retour", () => {
  assert.equal(withReturnPath("/auth/login", "/acheteur/produit/abc"), "/auth/login?next=%2Facheteur%2Fproduit%2Fabc");
  assert.equal(
    withReturnPath("/auth/register?role=acheteur", "/acheteur/produit/abc"),
    "/auth/register?role=acheteur&next=%2Facheteur%2Fproduit%2Fabc",
  );
  assert.equal(withReturnPath("/auth/login", "//evil.example"), "/auth/login");
  assert.equal(withReturnPath("/auth/login", null), "/auth/login");
});

test("après connexion : l'adresse demandée si elle est dans l'espace du rôle", () => {
  assert.equal(afterAuthPath("/acheteur/produit/abc", "acheteur"), "/acheteur/produit/abc");
  assert.equal(afterAuthPath("/acheteur", "acheteur"), "/acheteur");
  assert.equal(afterAuthPath("/acheteur/produit/abc", "agriculteur"), "/agriculteur");
  assert.equal(afterAuthPath("/acheteurs-faux", "acheteur"), "/acheteur");
  assert.equal(afterAuthPath(null, "livreur"), "/livreur");
  assert.equal(afterAuthPath("//evil.example", "acheteur"), "/acheteur");
});
