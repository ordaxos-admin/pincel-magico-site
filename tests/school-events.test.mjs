import assert from "node:assert/strict";
import test from "node:test";
import {
  ALL_CLASSES_AUDIENCE, addChecklistItem, addDaysIso, addEventItem, buildDemoSchoolEvents, buildParticipantsCsv,
  claimEventItem, createSchoolEvent, getEligibleStudents, getEventsForStudent, getParticipantBalance,
  getUpcomingEvents, registerParticipantPayment, releaseEventItem, removeChecklistItem, setEventStatus,
  setParticipantAuthorization, summarizeEvent, summarizeEventsOverview, syncEventParticipants, toggleChecklistItem,
} from "../src/lib/school-events.mjs";
import { initialOperationsData } from "../src/lib/school-demo-defaults.mjs";
import { ensureSchoolDemoStore } from "../src/lib/school-demo-store.mjs";

const TODAY = "2026-12-04";
const STUDENTS = [
  { id: 1, name: "Clara Matos", className: "3º ano · Turma A", status: "Ativa" },
  { id: 2, name: "Lucas Nogueira", className: "4º ano · Turma A", status: "Ativo" },
  { id: 3, name: "Helena Prado", className: "3º ano · Turma A", status: "Ativa" },
  { id: 4, name: "Pedro Lima", className: "3º ano · Turma A", status: "Inativo" },
];
const AUDIENCES = ["3º ano · Turma A", "4º ano · Turma A"];
const input = { id: 1, kind: "passeio", title: "Passeio ao museu", date: "2026-12-18", time: "08:00", audience: "3º ano · Turma A", costPerStudent: 35, deadline: "2026-12-10" };
const make = (extra = {}) => createSchoolEvent([], { ...input, ...extra }, STUDENTS, AUDIENCES, TODAY);

test("cria o evento com os alunos ativos do público e valida os campos", () => {
  const events = make();
  assert.equal(events[0].status, "Planejado");
  assert.deepEqual(events[0].participants.map((item) => item.studentId), [1, 3]);
  assert.ok(events[0].participants.every((item) => item.authorization === "pending" && item.paid === 0));
  assert.equal(make({ audience: ALL_CLASSES_AUDIENCE, id: 2 })[0].participants.length, 3);
  assert.throws(() => createSchoolEvent(events, input, STUDENTS, AUDIENCES, TODAY), /already exists/);
  assert.throws(() => make({ title: "  " }), TypeError);
  assert.throws(() => make({ kind: "viagem" }), TypeError);
  assert.throws(() => make({ date: "2026-12-03" }), /today or later/);
  assert.throws(() => make({ audience: "Turma inexistente" }), TypeError);
  assert.throws(() => make({ costPerStudent: -1 }), TypeError);
  assert.throws(() => make({ costPerStudent: 99999 }), TypeError);
  assert.throws(() => make({ deadline: "2026-12-30" }), /deadline/);
  assert.throws(() => createSchoolEvent("x", input, STUDENTS, AUDIENCES, TODAY), TypeError);
});

test("não altera a lista original ao cadastrar ou mudar algo", () => {
  const original = make();
  const snapshot = JSON.stringify(original);
  setParticipantAuthorization(original, 1, 1, "authorized", TODAY);
  addChecklistItem(original, 1, { text: "Contratar ônibus" });
  assert.equal(JSON.stringify(original), snapshot);
});

test("sincroniza novos alunos sem apagar quem já respondeu", () => {
  let events = setParticipantAuthorization(make(), 1, 1, "authorized", TODAY);
  const more = [...STUDENTS, { id: 5, name: "Davi Albuquerque", className: "3º ano · Turma A", status: "Ativo" }];
  events = syncEventParticipants(events, more);
  assert.equal(events[0].participants.length, 3);
  assert.equal(events[0].participants.find((item) => item.studentId === 1).authorization, "authorized");
  assert.deepEqual(getEligibleStudents(events[0], STUDENTS).map((item) => item.id), [1, 3]);
});

test("autorização: aceita só valores válidos e protege quem já pagou", () => {
  let events = make();
  assert.throws(() => setParticipantAuthorization(events, 1, 1, "talvez", TODAY), TypeError);
  assert.throws(() => setParticipantAuthorization(events, 1, 99, "authorized", TODAY), /not found/);
  events = setParticipantAuthorization(events, 1, 1, "authorized", TODAY);
  events = registerParticipantPayment(events, 1, 1, 35, TODAY);
  assert.throws(() => setParticipantAuthorization(events, 1, 1, "declined", TODAY), /Refund/);
});

test("pagamento: só autorizado, nunca acima do saldo, com centavos corretos", () => {
  let events = make({ costPerStudent: 35.5 });
  assert.throws(() => registerParticipantPayment(events, 1, 1, 10, TODAY), /authorized/);
  events = setParticipantAuthorization(events, 1, 1, "authorized", TODAY);
  events = registerParticipantPayment(events, 1, 1, 10.1, TODAY);
  events = registerParticipantPayment(events, 1, 1, 0.2, TODAY);
  const participant = events[0].participants.find((item) => item.studentId === 1);
  assert.equal(participant.paid, 10.3);
  assert.equal(getParticipantBalance(events[0], participant), 25.2);
  assert.throws(() => registerParticipantPayment(events, 1, 1, 25.21, TODAY), RangeError);
  assert.throws(() => registerParticipantPayment(events, 1, 1, 0, TODAY), TypeError);
  assert.throws(() => registerParticipantPayment(events, 1, 1, Number.NaN, TODAY), TypeError);
  events = registerParticipantPayment(events, 1, 1, 25.2, TODAY);
  assert.equal(getParticipantBalance(events[0], events[0].participants[0]), 0);
});

test("resumo: contagens, valores e prazo", () => {
  let events = make();
  events = setParticipantAuthorization(events, 1, 1, "authorized", TODAY);
  events = setParticipantAuthorization(events, 1, 3, "declined", TODAY);
  events = registerParticipantPayment(events, 1, 1, 20, TODAY);
  const summary = summarizeEvent(events[0], TODAY);
  assert.equal(summary.authorized, 1);
  assert.equal(summary.declined, 1);
  assert.equal(summary.pending, 0);
  assert.equal(summary.expected, 35);
  assert.equal(summary.collected, 20);
  assert.equal(summary.outstanding, 15);
  assert.equal(summary.daysUntil, 14);
  assert.equal(summary.deadlinePassed, false);
  assert.equal(summarizeEvent(events[0], "2026-12-11").deadlinePassed, true);
});

test("status: concluir exige data passada e evento fechado não recebe mudanças", () => {
  let events = make();
  assert.throws(() => setEventStatus(events, 1, "Concluído", TODAY), /already happened/);
  assert.throws(() => setEventStatus(events, 1, "Inventado", TODAY), TypeError);
  events = setEventStatus(events, 1, "Cancelado", TODAY);
  assert.throws(() => setParticipantAuthorization(events, 1, 1, "authorized", TODAY), /closed/);
  assert.throws(() => addEventItem(events, 1, { text: "Água", quantity: 2 }), /closed/);
  events = setEventStatus(events, 1, "Planejado", TODAY);
  const done = setEventStatus(events, 1, "Concluído", "2026-12-18");
  assert.throws(() => setEventStatus(done, 1, "Planejado", "2026-12-18"), /reopened/);
});

test("checklist: adiciona, marca e remove tarefas", () => {
  let events = make();
  events = addChecklistItem(events, 1, { text: "  Contratar ônibus  ", owner: "Secretaria", due: "2026-12-10" });
  events = addChecklistItem(events, 1, { text: "Reunir autorizações" });
  assert.deepEqual(events[0].checklist.map((item) => item.id), [1, 2]);
  assert.equal(events[0].checklist[0].text, "Contratar ônibus");
  assert.throws(() => addChecklistItem(events, 1, { text: " " }), TypeError);
  events = toggleChecklistItem(events, 1, 1);
  assert.equal(summarizeEvent(events[0], TODAY).checklistDone, 1);
  assert.throws(() => toggleChecklistItem(events, 1, 99), /not found/);
  events = removeChecklistItem(events, 1, 1);
  assert.equal(events[0].checklist.length, 1);
  events = addChecklistItem(events, 1, { text: "Nova tarefa" });
  assert.equal(events[0].checklist.at(-1).id, 3);
});

test("lista de itens: famílias se comprometem sem passar do necessário", () => {
  let events = addEventItem(make(), 1, { text: "Garrafas de água", quantity: 6 });
  assert.throws(() => addEventItem(events, 1, { text: "", quantity: 2 }), TypeError);
  assert.throws(() => addEventItem(events, 1, { text: "Água", quantity: 0 }), TypeError);
  events = claimEventItem(events, 1, 1, 1, 4);
  events = claimEventItem(events, 1, 1, 1, 1);
  assert.equal(events[0].items[0].claims[0].quantity, 5);
  assert.throws(() => claimEventItem(events, 1, 1, 3, 2), RangeError);
  assert.throws(() => claimEventItem(events, 1, 1, 99, 1), /not found/);
  events = claimEventItem(events, 1, 1, 3, 1);
  assert.equal(summarizeEvent(events[0], TODAY).itemsClaimed, 6);
  events = releaseEventItem(events, 1, 1, 1);
  assert.equal(summarizeEvent(events[0], TODAY).itemsClaimed, 1);
});

test("visão da família: só o público do aluno e sem cancelados", () => {
  let events = make();
  events = createSchoolEvent(events, { ...input, id: 2, audience: "4º ano · Turma A" }, STUDENTS, AUDIENCES, TODAY);
  events = createSchoolEvent(events, { ...input, id: 3, audience: ALL_CLASSES_AUDIENCE, title: "Festa" }, STUDENTS, AUDIENCES, TODAY);
  assert.deepEqual(getEventsForStudent(events, STUDENTS[0]).map((item) => item.id), [1, 3]);
  events = setEventStatus(events, 3, "Cancelado", TODAY);
  assert.deepEqual(getEventsForStudent(events, STUDENTS[0]).map((item) => item.id), [1]);
  assert.deepEqual(getEventsForStudent(events, undefined), []);
});

test("próximos eventos e visão geral ignoram os encerrados", () => {
  let events = createSchoolEvent([], { ...input, id: 1, date: "2026-12-20" }, STUDENTS, AUDIENCES, TODAY);
  events = createSchoolEvent(events, { ...input, id: 2, date: "2026-12-10", deadline: null }, STUDENTS, AUDIENCES, TODAY);
  events = createSchoolEvent(events, { ...input, id: 3, date: "2026-12-12", deadline: null }, STUDENTS, AUDIENCES, TODAY);
  events = setEventStatus(events, 3, "Cancelado", TODAY);
  assert.deepEqual(getUpcomingEvents(events, TODAY).map((item) => item.id), [2, 1]);
  assert.equal(getUpcomingEvents(events, TODAY, 1).length, 1);
  const overview = summarizeEventsOverview(events, TODAY);
  assert.equal(overview.upcoming, 2);
  assert.equal(overview.pendingAuthorizations, 4);
});

test("planilha: separador, formatação em reais e proteção contra fórmulas", () => {
  const people = [{ id: 1, name: "=SOMA(1;1)", className: "3º ano · Turma A", status: "Ativa" }, STUDENTS[2]];
  let events = createSchoolEvent([], { ...input, costPerStudent: 35.5 }, people, AUDIENCES, TODAY);
  events = setParticipantAuthorization(events, 1, 3, "authorized", TODAY);
  events = registerParticipantPayment(events, 1, 3, 10, TODAY);
  const csv = buildParticipantsCsv(events[0], people);
  const lines = csv.split("\r\n");
  assert.equal(lines[0], "Estudante;Turma;Autorização;Valor;Pago;Saldo");
  assert.ok(lines.some((line) => line.startsWith("Helena Prado;3º ano · Turma A;Autorizado;35,50;10,00;25,50")));
  assert.ok(lines.some((line) => line.startsWith("'=SOMA(1;1)") || line.startsWith("\"'=SOMA(1;1)")));
});

test("cenário de exemplo é relativo à data, coerente e não tem ninguém pagando sem autorizar", () => {
  const seeded = buildDemoSchoolEvents(TODAY, initialOperationsData.students);
  assert.equal(seeded.length, 5);
  assert.ok(seeded.every((event) => event.date >= TODAY));
  assert.ok(seeded.some((event) => event.kind === "formatura") && seeded.some((event) => event.kind === "passeio"));
  for (const event of seeded) {
    assert.ok(event.participants.length > 0, event.title);
    for (const participant of event.participants) {
      assert.ok(participant.paid === 0 || participant.authorization === "authorized");
      assert.ok(participant.paid <= event.costPerStudent);
    }
    for (const item of event.items) assert.ok(item.claims.reduce((sum, claim) => sum + claim.quantity, 0) <= item.quantity);
  }
  assert.equal(addDaysIso("2026-12-30", 3), "2027-01-02");
  assert.deepEqual(buildDemoSchoolEvents(TODAY, initialOperationsData.students), seeded);
});

test("os dados padrão da demonstração incluem os eventos e o armazenamento os preserva", () => {
  assert.ok(Array.isArray(initialOperationsData.schoolEvents) && initialOperationsData.schoolEvents.length >= 4);
  const memory = new Map();
  const storage = { getItem: (key) => memory.get(key) ?? null, setItem: (key, value) => memory.set(key, value), removeItem: (key) => memory.delete(key) };
  const snapshot = ensureSchoolDemoStore(storage, { school: {}, operations: initialOperationsData });
  assert.equal(snapshot.operations.schoolEvents.length, initialOperationsData.schoolEvents.length);
});
