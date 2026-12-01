import test from "node:test";
import assert from "node:assert/strict";
import { getSchoolBySlug } from "../src/lib/schools.ts";

test("resolves the pilot school with canonical institutional data", () => {
  const school = getSchoolBySlug("pincelmagico");
  assert.equal(school?.slug, "pincelmagico");
  assert.equal(school?.name, "Centro Educacional Pincel M\u00e1gico");
  assert.equal(school?.description.startsWith("Educa\u00e7\u00e3o Infantil"), true);
  assert.equal(school?.status, "pilot");
  assert.equal(school?.locale, "pt-BR");
});

test("normalizes harmless whitespace and casing", () => {
  assert.equal(getSchoolBySlug("  PINCELMAGICO ")?.slug, "pincelmagico");
});

test("returns null for unknown tenants", () => {
  assert.equal(getSchoolBySlug("escola-inexistente"), null);
});

test("rejects malformed and prototype-related slugs", () => {
  for (const slug of ["", "../pincelmagico", "pincelmagico/", "__proto__", "constructor", "escola..x"]) {
    assert.equal(getSchoolBySlug(slug), null, "rejected " + JSON.stringify(slug));
  }
});

test("keeps tenant configuration immutable", () => {
  assert.equal(Object.isFrozen(getSchoolBySlug("pincelmagico")), true);
});
