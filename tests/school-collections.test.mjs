import assert from "node:assert/strict";
import test from "node:test";
import {
  AGING_BUCKETS, buildCollectionMessage, buildDemoReceivablesSeed, daysBetween, getAgingBucket,
  getCollectionStage, getLatestActionByCharge, getOverdueBills, isPromiseBroken,
  mergeDemoReceivablesSeed, registerCollectionAction, shiftIsoDate, summarizeDelinquency,
} from "../src/lib/school-collections.mjs";

const TODAY = "2026-12-04";
const bills = [
  { id: 1, studentId: 1, student: "A", due: "2026-12-10", amount: 480, paidAmount: 0, status: "Em aberto" },
  { id: 2, studentId: 2, student: "B", due: "2026-12-01", amount: 480, paidAmount: 0, status: "Em aberto" },
  { id: 3, studentId: 3, student: "C", due: "2026-11-10", amount: 480, paidAmount: 240, status: "Parcial" },
  { id: 4, studentId: 4, student: "D", due: "2026-09-01", amount: 480, paidAmount: 0, status: "Em aberto" },
  { id: 5, studentId: 5, student: "E", due: "2026-11-01", amount: 480, paidAmount: 480, status: "Recebido" },
  { id: 6, studentId: 6, student: "F", due: "2026-11-01", amount: 480, paidAmount: 0, status: "Cancelada" },
];

test("calcula dias entre datas e rejeita datas inválidas", () => {
  assert.equal(daysBetween("2026-12-01", "2026-12-04"), 3);
  assert.equal(daysBetween("2026-12-04", "2026-12-01"), -3);
  assert.equal(daysBetween("2026-02-30", "2026-12-01"), 0);
  assert.equal(shiftIsoDate("2026-12-31", 1), "2027-01-01");
  assert.throws(() => shiftIsoDate("não é data", 1), TypeError);
});

test("classifica a faixa de atraso e a etapa da régua de cobrança", () => {
  assert.equal(getAgingBucket(0), null);
  assert.equal(getAgingBucket(1).id, "1-15");
  assert.equal(getAgingBucket(30).id, "16-30");
  assert.equal(getAgingBucket(45).id, "31-60");
  assert.equal(getAgingBucket(200).id, "60+");
  assert.equal(getCollectionStage(0).id, "none");
  assert.equal(getCollectionStage(3).id, "reminder");
  assert.equal(getCollectionStage(10).id, "notice");
  assert.equal(getCollectionStage(20).id, "contact");
  assert.equal(getCollectionStage(45).id, "negotiation");
  assert.equal(AGING_BUCKETS.length, 4);
});

test("lista só cobranças vencidas com saldo, da mais antiga à mais recente", () => {
  const overdue = getOverdueBills(bills, TODAY);
  assert.deepEqual(overdue.map((item) => item.id), [4, 3, 2]);
  assert.equal(overdue.find((item) => item.id === 3).balance, 240);
  assert.equal(overdue.find((item) => item.id === 2).daysOverdue, 3);
  assert.deepEqual(getOverdueBills("x", TODAY), []);
  assert.deepEqual(getOverdueBills(bills, "ontem"), []);
});

test("resume a inadimplência com taxa, faixas e valor a vencer", () => {
  const summary = summarizeDelinquency(bills, TODAY);
  assert.equal(summary.totalOverdue, 1200);
  assert.equal(summary.overdueCount, 3);
  assert.equal(summary.studentsInArrears, 3);
  assert.equal(summary.upcoming, 480);
  // cobrado com vencimento até hoje, sem a cancelada: B, C, D, E
  assert.equal(summary.billedToDate, 1920);
  assert.equal(summary.delinquencyRate, 62.5);
  assert.equal(summary.buckets.find((item) => item.id === "1-15").count, 1);
  assert.equal(summary.buckets.find((item) => item.id === "16-30").amount, 240);
  assert.equal(summary.buckets.find((item) => item.id === "60+").amount, 480);
  const empty = summarizeDelinquency([], TODAY);
  assert.equal(empty.delinquencyRate, 0);
  assert.equal(empty.buckets.length, 4);
});

test("a mensagem sugerida muda de tom com o atraso e cita o valor", () => {
  const [first, second, , last] = [3, 10, 20, 45].map((days) => {
    const bill = { student: "Lucas", reference: "Mensalidade", balance: 480, daysOverdue: days };
    return buildCollectionMessage({ ...bill, stage: getCollectionStage(days) }, "Escola Teste");
  });
  assert.match(first, /lembrar/);
  assert.match(second, /2ª via/);
  assert.match(last, /acordo com a Direção/);
  assert.match(first, /R\$\s?480,00/);
  assert.equal(buildCollectionMessage({ daysOverdue: 0 }, "X"), "");
});

test("registra ações de cobrança sem alterar a cobrança e valida os dados", () => {
  const input = { id: 1, chargeId: 2, type: "reminder", message: "Olá", createdAt: "2026-12-04T10:00:00.000Z", actorRole: "finance" };
  const actions = registerCollectionAction([], bills, input, TODAY);
  assert.equal(actions.length, 1);
  assert.equal(actions[0].student, "B");
  assert.equal(actions[0].channel, "portal");
  assert.equal(bills[1].status, "Em aberto");

  assert.throws(() => registerCollectionAction(actions, bills, input, TODAY), /already exists/);
  assert.throws(() => registerCollectionAction([], bills, { ...input, id: 2, type: "ligar" }, TODAY), TypeError);
  assert.throws(() => registerCollectionAction([], bills, { ...input, id: 2, chargeId: 99 }, TODAY), /not found/);
  assert.throws(() => registerCollectionAction([], bills, { ...input, id: 2, chargeId: 5 }, TODAY), /no outstanding balance/);
  assert.throws(() => registerCollectionAction([], bills, { id: 2, chargeId: 2, type: "promise", promisedDate: "2026-12-03" }, TODAY), RangeError);
  assert.throws(() => registerCollectionAction([], bills, { id: 2, chargeId: 2, type: "promise", promisedDate: "2027-06-01" }, TODAY), RangeError);
  assert.throws(() => registerCollectionAction([], bills, { id: 2, chargeId: 2, type: "promise" }, TODAY), TypeError);
  assert.throws(() => registerCollectionAction([], bills, { id: 2, chargeId: 2, type: "note", note: "  " }, TODAY), TypeError);
  const promise = registerCollectionAction(actions, bills, { id: 2, chargeId: 2, type: "promise", promisedDate: "2026-12-08", actorRole: "finance" }, TODAY);
  assert.equal(promise[1].promisedDate, "2026-12-08");
});

test("identifica a última ação por cobrança e promessas quebradas", () => {
  const actions = [
    { id: 1, chargeId: 2, type: "reminder", createdAt: "2026-12-01T08:00:00.000Z" },
    { id: 2, chargeId: 2, type: "promise", promisedDate: "2026-12-03", createdAt: "2026-12-02T08:00:00.000Z" },
  ];
  const latest = getLatestActionByCharge(actions);
  assert.equal(latest.get(2).id, 2);
  assert.equal(isPromiseBroken(latest.get(2), bills[1], TODAY), true);
  assert.equal(isPromiseBroken({ ...latest.get(2), promisedDate: "2026-12-10" }, bills[1], TODAY), false);
  assert.equal(isPromiseBroken(latest.get(2), bills[4], TODAY), false);
  assert.equal(isPromiseBroken(actions[0], bills[1], TODAY), false);
});

test("o cenário de demonstração gera atrasos coerentes e se mescla sem duplicar", () => {
  const seed = buildDemoReceivablesSeed(TODAY);
  const summary = summarizeDelinquency(seed.bills, TODAY);
  assert.equal(summary.overdueCount, 4);
  assert.equal(summary.studentsInArrears, 3);
  assert.ok(summary.delinquencyRate > 5 && summary.delinquencyRate < 20, "a demonstração deve ter uma taxa realista");
  const existing = { bills: [{ id: 1, student: "Clara Matos", due: "2026-12-10", amount: 480, status: "Em aberto" }], billingPlans: [], payments: [] };
  const merged = mergeDemoReceivablesSeed(existing, TODAY);
  assert.equal(merged.bills.length, 1 + seed.bills.length);
  assert.equal(mergeDemoReceivablesSeed(merged, TODAY).bills.length, merged.bills.length);
});
