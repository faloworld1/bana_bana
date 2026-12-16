import { test } from "node:test";
import assert from "node:assert/strict";
import { formatSenegalPhone, normalizeSenegalPhone } from "./phone.ts";

test("numéros sénégalais saisis de différentes façons → +221XXXXXXXXX", () => {
  for (const input of ["771234567", "77 123 45 67", "77.123.45.67", "+221 77 123 45 67", "00221771234567", "221771234567", "+221-77-123-45-67"]) {
    assert.equal(normalizeSenegalPhone(input), "+221771234567", input);
  }
  assert.equal(normalizeSenegalPhone("70 000 00 00"), "+221700000000");
  assert.equal(normalizeSenegalPhone("33 821 00 00"), "+221338210000");
});

test("numéros refusés", () => {
  for (const input of ["", "   ", "12345", "79 123 45 67", "77 123 45 6", "77 123 45 678", "+33 6 12 34 56 78", "77-ABC-45-67", "+221 77 123 45 67 ext 2"]) {
    assert.equal(normalizeSenegalPhone(input), null, input);
  }
  assert.equal(normalizeSenegalPhone(null), null);
});

test("affichage lisible", () => {
  assert.equal(formatSenegalPhone("+221771234567"), "+221 77 123 45 67");
  assert.equal(formatSenegalPhone("autre"), "autre");
});
