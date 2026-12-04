import test from "node:test";
import assert from "node:assert/strict";
import {
  acknowledgeSchoolNotice,
  getVisibleSchoolNotices,
  isSchoolNoticeAcknowledged,
  markFamilyMessageAnswered,
} from "../src/lib/school-communication.mjs";

const notices = [
  {
    id: 1, title: "Aviso geral", body: "Mensagem", date: "Hoje",
    audience: "Todas as turmas", requiresAcknowledgement: false,
  },
  {
    id: 2, title: "Reunião", body: "Confirmar presença", date: "09/12/2026",
    audience: "3º ano · Turma A", requiresAcknowledgement: true, acknowledgements: [],
  },
  {
    id: 3, title: "Outra turma", body: "Mensagem", date: "Hoje",
    audience: "4º ano · Turma A", requiresAcknowledgement: true, acknowledgements: [],
  },
];

test("family sees only notices for its class and notices addressed to all classes", () => {
  assert.deepEqual(
    getVisibleSchoolNotices(notices, "3º ano · Turma A").map((notice) => notice.id),
    [1, 2],
  );
  assert.deepEqual(getVisibleSchoolNotices(null, "3º ano · Turma A"), []);
});

test("family acknowledges a required notice with a dated receipt", () => {
  const saved = acknowledgeSchoolNotice(
    notices, 2, 1, "2026-12-04T12:30:00.000Z",
  );
  assert.equal(isSchoolNoticeAcknowledged(saved[1], 1), true);
  assert.deepEqual(saved[1].acknowledgements, [
    { guardianId: 1, acknowledgedAt: "2026-12-04T12:30:00.000Z" },
  ]);
  assert.equal(saved[0], notices[0]);
  assert.equal(saved[2], notices[2]);
});

test("acknowledgement is idempotent and does not duplicate a guardian receipt", () => {
  const first = acknowledgeSchoolNotice(notices, 2, 1, "2026-12-04T12:30:00.000Z");
  const retry = acknowledgeSchoolNotice(first, 2, 1, "2026-12-04T12:35:00.000Z");
  assert.equal(retry[1].acknowledgements.length, 1);
  assert.equal(retry[1].acknowledgements[0].acknowledgedAt, "2026-12-04T12:30:00.000Z");
});

test("does not acknowledge informational notices or invalid receipts", () => {
  const noAck = acknowledgeSchoolNotice(notices, 1, 1, "2026-12-04T12:30:00.000Z");
  assert.equal(noAck[0].acknowledgements, undefined);
  const invalid = acknowledgeSchoolNotice(notices, 2, 1, "invalid");
  assert.deepEqual(invalid, notices);
  assert.equal(isSchoolNoticeAcknowledged(notices[1], -1), false);
});

test("family message moves to answered state with a timestamp", () => {
  const messages = [
    { id: 1, subject: "Calendário", status: "Recebida" },
    { id: 2, subject: "Matrícula", status: "Recebida" },
  ];
  const saved = markFamilyMessageAnswered(messages, 1, "2026-12-04T13:00:00.000Z", "A reunião será às 9h.");
  assert.equal(saved[0].status, "Respondida");
  assert.equal(saved[0].answeredAt, "2026-12-04T13:00:00.000Z");
  assert.equal(saved[0].response, "A reunião será às 9h.");
  assert.equal(saved[1], messages[1]);
});

test("message answer retries are idempotent", () => {
  const messages = [{ id: 1, subject: "Calendário", status: "Recebida" }];
  const first = markFamilyMessageAnswered(messages, 1, "2026-12-04T13:00:00.000Z");
  const retry = markFamilyMessageAnswered(first, 1, "2026-12-04T13:05:00.000Z");
  assert.equal(retry[0].answeredAt, "2026-12-04T13:00:00.000Z");
});
