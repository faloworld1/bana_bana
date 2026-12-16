import { test } from "node:test";
import assert from "node:assert/strict";
// @ts-expect-error module JavaScript du service worker, sans types
import { notificationTarget } from "../../worker/notificationTarget.mjs";

const ORIGIN = "https://bana-bana.sn";

test("notification : chemins du site acceptés", () => {
  assert.equal(notificationTarget("/agriculteur#commandes", ORIGIN), `${ORIGIN}/agriculteur#commandes`);
  assert.equal(notificationTarget("/livreur", ORIGIN), `${ORIGIN}/livreur`);
});

test("notification : jamais un autre site", () => {
  for (const raw of ["//evil.com", "/\\evil.com", "/\\/evil.com", "https://evil.com/x", "javascript:alert(1)", 42, null]) {
    assert.equal(notificationTarget(raw, ORIGIN), `${ORIGIN}/`, String(raw));
  }
});
