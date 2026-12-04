import assert from "node:assert/strict";
import test from "node:test";

import { buildClassTasksCsv, filterTasks, getClassTaskSummary, getDateInputValue, getNoticesForAudience, getTaskDueStatus, getUpcomingTasks, normalizeEvents, normalizeMaterials, normalizeNotices, normalizeTasks, restorePortalDemoState, serializePortalDemoState, toggleTaskCompletion } from "../src/lib/portal-demo-state.mjs";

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

test("preserves communication metadata and valid acknowledgement receipts", () => {
  const result = normalizeNotices([{
    id: 15,
    title: "Reunião",
    body: "Confirmar ciência.",
    date: "2026-12-09",
    audience: "3º ano · Turma A",
    category: "Reunião",
    requiresAcknowledgement: true,
    acknowledgements: [
      { guardianId: 1, acknowledgedAt: "2026-12-04T12:00:00.000Z" },
      { guardianId: -1, acknowledgedAt: "invalid" },
    ],
  }]);

  assert.deepEqual(result, [{
    id: 15,
    title: "Reunião",
    body: "Confirmar ciência.",
    date: "2026-12-09",
    audience: "3º ano · Turma A",
    category: "Reunião",
    requiresAcknowledgement: true,
    acknowledgements: [{ guardianId: 1, acknowledgedAt: "2026-12-04T12:00:00.000Z" }],
  }]);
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


test("selects pending tasks for one class in nearest-due-date order", () => {
  const tasks = [
    { id: 1, title: "Mais tarde", subject: "Ciências", due: "2026-12-20", done: false, className: "3º ano · Turma A" },
    { id: 2, title: "Já concluída", subject: "História", due: "2026-12-02", done: true, className: "3º ano · Turma A" },
    { id: 3, title: "Outra turma", subject: "Matemática", due: "2026-12-03", done: false, className: "4º ano · Turma A" },
    { id: 4, title: "Prazo próximo", subject: "Português", due: "2026-12-05", done: false, className: "3º ano · Turma A" },
    { id: 5, title: "Prazo intermediário", subject: "Matemática", due: "2026-12-10", done: false, className: "3º ano · Turma A" },
    { id: 6, title: "Data inválida", subject: "Ciências", due: "2026-99-99", done: false, className: "3º ano · Turma A" },
  ];

  assert.deepEqual(
    getUpcomingTasks(tasks, "3º ano · Turma A").map((task) => task.id),
    [4, 5, 1],
  );
});

test("limits upcoming tasks and safely handles invalid input", () => {
  const tasks = [
    { id: 1, title: "Primeira", subject: "Português", due: "2026-12-05", done: false, className: "3º ano · Turma A" },
    { id: 2, title: "Segunda", subject: "Matemática", due: "2026-12-06", done: false, className: "3º ano · Turma A" },
  ];

  assert.deepEqual(getUpcomingTasks(tasks, "3º ano · Turma A", 1).map((task) => task.id), [1]);
  assert.deepEqual(getUpcomingTasks(null, "3º ano · Turma A"), []);
  assert.deepEqual(getUpcomingTasks(tasks, "3º ano · Turma A", 0), []);
});


test("migrates valid legacy tasks to the default demo class", () => {
  assert.deepEqual(normalizeTasks([
    { id: 20, title: "Leitura", subject: "Português", due: "2026-12-10", done: false },
  ]), [
    { id: 20, title: "Leitura", subject: "Português", due: "2026-12-10", done: false, className: "3º ano · Turma A" },
  ]);
});

test("preserves task classes and discards malformed task records", () => {
  assert.deepEqual(normalizeTasks([
    null,
    { id: 21, title: "Sem data", subject: "História", due: "amanhã", done: false },
    { id: 22, title: "Data impossível", subject: "Ciências", due: "2026-02-30", done: false },
    { id: 23, title: "Matemática", subject: "Matemática", due: "2026-12-12", done: true, className: "5º ano · Turma B" },
  ]), [
    { id: 23, title: "Matemática", subject: "Matemática", due: "2026-12-12", done: true, className: "5º ano · Turma B" },
  ]);
});

test("returns null for a non-array task collection and preserves an empty one", () => {
  assert.equal(normalizeTasks({}), null);
  assert.deepEqual(normalizeTasks([]), []);
});

test("normalizes valid events and migrates unknown audiences to all classes", () => {
  assert.deepEqual(normalizeEvents([
    { id: 30, title: "Reunião", date: "2026-12-12", time: "14:30", audience: "Turma antiga", description: "Encontro demonstrativo." },
  ]), [
    { id: 30, title: "Reunião", date: "2026-12-12", time: "14:30", audience: "Todas as turmas", description: "Encontro demonstrativo." },
  ]);
});

test("discards malformed events, invalid dates and invalid times", () => {
  assert.deepEqual(normalizeEvents([
    null,
    { id: 31, title: "Data impossível", date: "2026-02-30", time: "10:00", description: "Inválido" },
    { id: 32, title: "Hora impossível", date: "2026-12-12", time: "25:90", description: "Inválido" },
    { id: 33, title: "Evento válido", date: "2026-12-12", time: "09:15", description: "Válido", audience: "3º ano · Turma A" },
  ]), [
    { id: 33, title: "Evento válido", date: "2026-12-12", time: "09:15", audience: "3º ano · Turma A", description: "Válido" },
  ]);
});


test("creates local date input defaults across month and year boundaries", () => {
  const referenceDate = new Date(2026, 11, 30, 12, 0, 0);

  assert.equal(getDateInputValue(0, referenceDate), "2026-12-30");
  assert.equal(getDateInputValue(3, referenceDate), "2027-01-02");
  assert.equal(getDateInputValue(7, referenceDate), "2027-01-06");
  assert.equal(getDateInputValue(-1, referenceDate), "2026-12-29");
});

test("returns an empty date value for invalid date helper arguments", () => {
  assert.equal(getDateInputValue(Number.NaN, new Date(2026, 11, 1)), "");
  assert.equal(getDateInputValue(1, new Date(Number.NaN)), "");
});


test("classifies overdue, pending and completed tasks using the local school date", () => {
  const today = new Date(2026, 11, 2, 12, 0, 0);
  assert.equal(getTaskDueStatus({ due: "2026-12-01", done: false }, today), "Atrasada");
  assert.equal(getTaskDueStatus({ due: "2026-12-02", done: false }, today), "Pendente");
  assert.equal(getTaskDueStatus({ due: "2026-12-03", done: false }, today), "Pendente");
  assert.equal(getTaskDueStatus({ due: "2026-12-01", done: true }, today), "Concluída");
  assert.equal(getTaskDueStatus({ due: "2026-02-30", done: false }, today), "Pendente");
});

test("summarizes task completion from one class without counting other classes", () => {
  const tasks = [
    { id: 1, title: "Leitura", subject: "Português", due: "2026-12-05", done: true, className: "3º ano · Turma A" },
    { id: 2, title: "Matemática", subject: "Matemática", due: "2026-12-06", done: false, className: "3º ano · Turma A" },
    { id: 3, title: "Ciências", subject: "Ciências", due: "2026-12-07", done: false, className: "4º ano · Turma A" },
    { id: 4, title: "Registro inválido", subject: "História", due: "2026-02-30", done: true, className: "3º ano · Turma A" },
  ];
  assert.deepEqual(getClassTaskSummary(tasks, "3º ano · Turma A", new Date(2026, 11, 7, 12)), {
    total: 2,
    completed: 1,
    pending: 1,
    overdue: 1,
    completionRate: 50,
  });
});

test("returns a zeroed task summary for empty or invalid class data", () => {
  assert.deepEqual(getClassTaskSummary([], "3º ano · Turma A"), {
    total: 0, completed: 0, pending: 0, overdue: 0, completionRate: 0,
  });
  assert.deepEqual(getClassTaskSummary(null, "3º ano · Turma A"), {
    total: 0, completed: 0, pending: 0, overdue: 0, completionRate: 0,
  });
});


test("counts overdue class tasks but excludes completed and other-class tasks", () => {
  const tasks = [
    { id: 10, title: "Atrasada", subject: "Português", due: "2026-12-01", done: false, className: "3º ano · Turma A" },
    { id: 11, title: "Concluída", subject: "Matemática", due: "2026-12-01", done: true, className: "3º ano · Turma A" },
    { id: 12, title: "No prazo", subject: "Ciências", due: "2026-12-08", done: false, className: "3º ano · Turma A" },
    { id: 13, title: "Outra turma", subject: "História", due: "2026-12-01", done: false, className: "4º ano · Turma A" },
  ];
  const result = getClassTaskSummary(tasks, "3º ano · Turma A", new Date(2026, 11, 2, 12));
  assert.equal(result.total, 3);
  assert.equal(result.overdue, 1);
  assert.equal(result.pending, 2);
  assert.equal(result.completionRate, 33);
});

test("does not mark tasks overdue when the reference date is invalid", () => {
  const tasks = [
    { id: 14, title: "Atividade", subject: "Português", due: "2026-12-01", done: false, className: "3º ano · Turma A" },
  ];
  assert.equal(getClassTaskSummary(tasks, "3º ano · Turma A", new Date(Number.NaN)).overdue, 0);
});


test("filters tasks by class and calculated pending, overdue and completed status", () => {
  const tasks = [
    { id: 1, title: "Leitura da semana", subject: "Português", due: "2026-12-01", done: false, className: "3º ano · Turma A" },
    { id: 2, title: "Contas", subject: "Matemática", due: "2026-12-08", done: false, className: "3º ano · Turma A" },
    { id: 3, title: "Texto", subject: "Português", due: "2026-12-02", done: true, className: "3º ano · Turma A" },
    { id: 4, title: "Outra turma", subject: "Português", due: "2026-12-01", done: false, className: "4º ano · Turma A" },
  ];
  const today = new Date(2026, 11, 2, 12);

  assert.deepEqual(filterTasks(tasks, "3º ano · Turma A", "", "atrasadas", today).map(task => task.id), [1]);
  assert.deepEqual(filterTasks(tasks, "3º ano · Turma A", "", "pendentes", today).map(task => task.id), [2]);
  assert.deepEqual(filterTasks(tasks, "3º ano · Turma A", "", "concluidas", today).map(task => task.id), [3]);
  assert.deepEqual(filterTasks(tasks, "3º ano · Turma A", "", "todos", today).map(task => task.id), [1, 3, 2]);
});

test("combines case-insensitive search with status and safely handles invalid filters", () => {
  const tasks = [
    { id: 1, title: "Leitura da semana", subject: "Língua Portuguesa", due: "2026-12-08", done: false, className: "3º ano · Turma A" },
    { id: 2, title: "Desafios de matemática", subject: "Matemática", due: "2026-12-09", done: false, className: "3º ano · Turma A" },
    { id: 3, title: "Registro inválido", subject: "Português", due: "2026-02-30", done: false, className: "3º ano · Turma A" },
  ];
  const today = new Date(2026, 11, 2, 12);

  assert.deepEqual(filterTasks(tasks, "3º ano · Turma A", " MATEMÁTICA ", "pendentes", today).map(task => task.id), [2]);
  assert.deepEqual(filterTasks(tasks, "3º ano · Turma A", "", "status inválido", today).map(task => task.id), [1, 2]);
  assert.deepEqual(filterTasks(null, "3º ano · Turma A"), []);
});


test("student completion and reopening update the student filter and teacher summary consistently", () => {
  const original = [
    { id: 90, title: "Leitura compartilhada", subject: "Língua Portuguesa", due: "2026-12-05", done: false, className: "3º ano · Turma A" },
    { id: 91, title: "Outra turma", subject: "Matemática", due: "2026-12-06", done: false, className: "4º ano · Turma A" },
  ];
  const today = new Date(2026, 11, 2, 12);

  const completed = toggleTaskCompletion(original, 90);
  assert.equal(original[0].done, false, "the original snapshot must remain unchanged");
  assert.deepEqual(filterTasks(completed, "3º ano · Turma A", "", "concluidas", today).map(task => task.id), [90]);
  assert.deepEqual(filterTasks(completed, "3º ano · Turma A", "", "pendentes", today), []);
  assert.deepEqual(getClassTaskSummary(completed, "3º ano · Turma A", today), {
    total: 1, completed: 1, pending: 0, overdue: 0, completionRate: 100,
  });

  const reopened = toggleTaskCompletion(completed, 90);
  assert.deepEqual(filterTasks(reopened, "3º ano · Turma A", "", "pendentes", today).map(task => task.id), [90]);
  assert.deepEqual(filterTasks(reopened, "3º ano · Turma A", "", "concluidas", today), []);
  assert.deepEqual(getClassTaskSummary(reopened, "3º ano · Turma A", today), {
    total: 1, completed: 0, pending: 1, overdue: 0, completionRate: 0,
  });
  assert.deepEqual(original[1], reopened[1], "unrelated classes must remain unchanged");
});

test("task completion toggle safely handles unknown identifiers and invalid data", () => {
  const tasks = [{ id: 1, title: "Leitura", done: false }];
  assert.deepEqual(toggleTaskCompletion(tasks, 999), tasks);
  assert.deepEqual(toggleTaskCompletion(null, 1), []);
  assert.deepEqual(toggleTaskCompletion(tasks, Number.NaN), tasks);
});


test("serializes and restores all four portal collections as one canonical snapshot", () => {
  const defaults = { notices: [], tasks: [], materials: [], events: [] };
  const snapshot = {
    notices: [{ id: 1, title: "Reunião", body: "Quinta-feira", date: "Agora", audience: "3º ano · Turma A" }],
    tasks: [{ id: 2, title: "Leitura", subject: "Português", due: "2026-12-08", done: true, className: "3º ano · Turma A" }],
    materials: [{ id: 3, title: "Apostila", subject: "Matemática", description: "Capítulo 2", className: "4º ano · Turma A" }],
    events: [{ id: 4, title: "Feira", date: "2026-12-10", time: "09:30", audience: "Todas as turmas", description: "Evento demonstrativo" }],
    ignored: "field outside the canonical schema",
  };

  const serialized = serializePortalDemoState(snapshot);
  assert.equal(typeof serialized, "string");
  assert.deepEqual(restorePortalDemoState(serialized, defaults), {
    notices: snapshot.notices,
    tasks: snapshot.tasks,
    materials: snapshot.materials,
    events: snapshot.events,
  });
  assert.equal(serialized.includes("ignored"), false);
});

test("restores valid collections and falls back independently for missing or invalid collections", () => {
  const defaults = {
    notices: [{ id: 90, title: "Padrão", body: "Aviso", date: "Hoje", audience: "Todas as turmas" }],
    tasks: [{ id: 91, title: "Padrão", subject: "Português", due: "2026-12-09", done: false, className: "3º ano · Turma A" }],
    materials: [],
    events: [],
  };
  const restored = restorePortalDemoState(JSON.stringify({
    notices: [{ id: 1, title: "Novo aviso", body: "Texto", date: "Agora", audience: "3º ano · Turma A" }],
    tasks: "not-an-array",
    materials: [{ id: 2, title: "Material", subject: "Ciências", description: "Resumo", className: "4º ano · Turma A" }],
  }), defaults);

  assert.equal(restored.notices[0].id, 1);
  assert.equal(restored.tasks[0].id, 91);
  assert.equal(restored.materials[0].id, 2);
  assert.deepEqual(restored.events, []);
});

test("malformed storage payloads restore safe demo defaults", () => {
  const defaults = {
    notices: [{ id: 1, title: "Aviso", body: "Texto", date: "Hoje", audience: "Todas as turmas" }],
    tasks: [{ id: 2, title: "Atividade", subject: "Português", due: "2026-12-09", done: false, className: "3º ano · Turma A" }],
    materials: [],
    events: [],
  };

  assert.deepEqual(restorePortalDemoState("{invalid", defaults), defaults);
  assert.deepEqual(restorePortalDemoState(null, defaults), defaults);
  assert.deepEqual(restorePortalDemoState(JSON.stringify(["invalid root"]), defaults), defaults);
});

test("simulates saving in one tab, restoring after reload, and syncing a student update to another tab", () => {
  const defaults = { notices: [], tasks: [], materials: [], events: [] };
  const teacherTab = {
    notices: [{ id: 1, title: "Lembrete", body: "Ler em casa", date: "Agora", audience: "3º ano · Turma A" }],
    tasks: [{ id: 2, title: "Leitura", subject: "Português", due: "2026-12-08", done: false, className: "3º ano · Turma A" }],
    materials: [],
    events: [],
  };

  const persisted = serializePortalDemoState(teacherTab);
  const reloadedTeacherTab = restorePortalDemoState(persisted, defaults);
  const studentTab = restorePortalDemoState(persisted, defaults);
  const studentUpdate = {
    ...studentTab,
    tasks: toggleTaskCompletion(studentTab.tasks, 2),
  };
  const storageEventPayload = serializePortalDemoState(studentUpdate);
  const syncedTeacherTab = restorePortalDemoState(storageEventPayload, defaults);

  assert.equal(reloadedTeacherTab.tasks[0].done, false);
  assert.equal(studentUpdate.tasks[0].done, true);
  assert.equal(syncedTeacherTab.tasks[0].done, true);
  assert.equal(getClassTaskSummary(syncedTeacherTab.tasks, "3º ano · Turma A", new Date(2026, 11, 2, 12)).completionRate, 100);
});


test("builds a class CSV report with local due dates and calculated status", () => {
  const tasks = [
    { id: 2, title: "Desafios", subject: "Matemática", due: "2026-12-08", done: false, className: "3º ano · Turma A" },
    { id: 1, title: "Leitura", subject: "Português", due: "2026-12-01", done: false, className: "3º ano · Turma A" },
    { id: 3, title: "Concluída", subject: "Ciências", due: "2026-12-02", done: true, className: "3º ano · Turma A" },
    { id: 4, title: "Outra turma", subject: "História", due: "2026-12-01", done: false, className: "4º ano · Turma A" },
    { id: 5, title: "Registro inválido", subject: "História", due: "2026-02-30", done: false, className: "3º ano · Turma A" },
  ];

  assert.equal(buildClassTasksCsv(tasks, "3º ano · Turma A", new Date(2026, 11, 2, 12)), [
    "Turma;Atividade;Componente;Prazo de entrega;Situação",
    "3º ano · Turma A;Leitura;Português;01/12/2026;Atrasada",
    "3º ano · Turma A;Concluída;Ciências;02/12/2026;Concluída",
    "3º ano · Turma A;Desafios;Matemática;08/12/2026;Pendente",
  ].join("\r\n"));
});

test("escapes CSV delimiters, quotes and line breaks and rejects invalid class names", () => {
  const tasks = [
    { id: 1, title: 'Projeto; "natureza"\nparte 2', subject: "Ciências", due: "2026-12-03", done: false, className: "3º ano · Turma A" },
  ];
  const csv = buildClassTasksCsv(tasks, "3º ano · Turma A", new Date(2026, 11, 2, 12));

  assert.ok(csv.includes('"Projeto; ""natureza""\nparte 2"'));
  assert.equal(buildClassTasksCsv(tasks, "", new Date(2026, 11, 2)), "");
  assert.equal(buildClassTasksCsv(null, "3º ano · Turma A"), "Turma;Atividade;Componente;Prazo de entrega;Situação");
});
