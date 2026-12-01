import assert from "node:assert/strict";
import test from "node:test";

import { getNoticesForAudience, normalizeMaterials, normalizeNotices } from "../src/lib/portal-demo-state.mjs";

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


test("returns null when stored notices are not an array", () => {
  assert.equal(normalizeNotices(null), null);
  assert.equal(normalizeNotices({ notices: [] }), null);
});

test("migrates legacy notices to all classes", () => {
  assert.deepEqual(normalizeNotices([
    { id: 10, title: "Aviso antigo", body: "Mensagem anterior.", date: "Ontem" },
  ]), [
    { id: 10, title: "Aviso antigo", body: "Mensagem anterior.", date: "Ontem", audience: "Todas as turmas" },
  ]);
});

test("preserves a notice targeted to a specific class", () => {
  const result = normalizeNotices([
    { id: 11, title: "Leitura", body: "Ler em casa.", date: "Hoje", audience: "3º ano · Turma A" },
  ]);
  assert.equal(result?.[0]?.audience, "3º ano · Turma A");
});

test("falls back to all classes for an unknown notice audience", () => {
  const result = normalizeNotices([
    { id: 12, title: "Aviso", body: "Mensagem.", date: "Hoje", audience: "Turma inválida" },
  ]);
  assert.equal(result?.[0]?.audience, "Todas as turmas");
});

test("discards malformed notices but keeps valid entries", () => {
  const result = normalizeNotices([
    null,
    { id: 13, title: "Sem corpo", date: "Hoje" },
    { id: 14, title: "Válido", body: "Mensagem.", date: "Hoje", audience: "Todas as turmas" },
  ]);
  assert.deepEqual(result, [
    { id: 14, title: "Válido", body: "Mensagem.", date: "Hoje", audience: "Todas as turmas" },
  ]);
});


test("shows only class notices and notices addressed to all classes", () => {
  const notices = [
    { id: 1, title: "Geral", body: "Todas as turmas.", date: "Hoje", audience: "Todas as turmas" },
    { id: 2, title: "3º ano", body: "Turma A.", date: "Hoje", audience: "3º ano · Turma A" },
    { id: 3, title: "4º ano", body: "Outra turma.", date: "Hoje", audience: "4º ano · Turma A" },
  ];

  assert.deepEqual(
    getNoticesForAudience(notices, "3º ano · Turma A").map((notice) => notice.id),
    [1, 2],
  );
});

test("returns an empty list for an invalid notice collection", () => {
  assert.deepEqual(getNoticesForAudience(null, "3º ano · Turma A"), []);
  assert.deepEqual(getNoticesForAudience({}, "3º ano · Turma A"), []);
});
