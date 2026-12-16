import { test } from "node:test";
import assert from "node:assert/strict";
import { buyerOrderErrorKey, isDatabaseSignupError, showsDeliveryCode } from "./orderErrors.ts";

test("hints SQL des commandes → texte affiché", () => {
  assert.equal(buyerOrderErrorKey("not_cancellable"), "notCancellable");
  assert.equal(buyerOrderErrorKey("too_late"), "issueTooLate");
  assert.equal(buyerOrderErrorKey("already_reported"), "issueAlready");
  assert.equal(buyerOrderErrorKey("not_delivered"), "actionFailed");
  assert.equal(buyerOrderErrorKey(undefined), "actionFailed");
});

test("code client affiché seulement entre confirmation et livraison", () => {
  assert.equal(showsDeliveryCode("confirmee"), true);
  assert.equal(showsDeliveryCode("en_livraison"), true);
  for (const s of ["en_attente", "livree", "annulee"]) assert.equal(showsDeliveryCode(s), false);
});

test("erreur base à l'inscription reconnue", () => {
  assert.equal(isDatabaseSignupError("Database error saving new user"), true);
  assert.equal(isDatabaseSignupError("User already registered"), false);
});
