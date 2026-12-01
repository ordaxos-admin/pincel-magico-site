import assert from "node:assert/strict";
import test from "node:test";

import { normalizeMaterials } from "../src/lib/portal-demo-state.mjs";

test("returns null when the stored value is not a material array", () => {
  assert.equal(normalizeMaterials(null), null);
  assert.equal(normalizeMaterials({ materials: [] }), null);
  assert.equal(normalizeMaterials("invalid"), null);
});

test("migrates legacy materials to the default demo class", () => {
  const result = normalizeMaterials([
    {
      id: 1,
      title: "Caderno de leitura",
      subject: "Língua Portuguesa",
      description: "Registre três ideias principais.",
    },
  ]);

  assert.deepEqual(result, [
    {
      id: 1,
      title: "Caderno de leitura",
      subject: "Língua Portuguesa",
      description: "Registre três ideias principais.",
      className: "3º ano · Turma A",
    },
  ]);
});

test("preserves the class assigned to current materials", () => {
  const result = normalizeMaterials([
    {
      id: 2,
      title: "Desafios com números",
      subject: "Matemática",
      description: "Resolva os exercícios.",
      className: "4º ano · Turma A",
    },
  ]);

  assert.equal(result?.[0]?.className, "4º ano · Turma A");
});

test("discards malformed entries without discarding valid materials", () => {
  const result = normalizeMaterials([
    null,
    "not a material",
    { id: 3, title: "Incomplete" },
    {
      id: 4,
      title: "Pequenos exploradores",
      subject: "Ciências",
      description: "Observe uma planta.",
    },
  ]);

  assert.equal(result?.length, 1);
  assert.equal(result?.[0]?.id, 4);
});

test("keeps an intentionally empty material list empty", () => {
  assert.deepEqual(normalizeMaterials([]), []);
});

test("falls back to the demo class for unknown classes and unsafe identifiers", () => {
  const result = normalizeMaterials([
    {
      id: Number.POSITIVE_INFINITY,
      title: "Invalid identifier",
      subject: "Ciências",
      description: "This entry must be discarded.",
      className: "3º ano · Turma A",
    },
    {
      id: 5,
      title: "Material with unknown class",
      subject: "História",
      description: "This entry must remain visible.",
      className: "Turma inexistente",
    },
  ]);

  assert.deepEqual(result, [
    {
      id: 5,
      title: "Material with unknown class",
      subject: "História",
      description: "This entry must remain visible.",
      className: "3º ano · Turma A",
    },
  ]);
});
