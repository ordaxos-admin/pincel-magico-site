import test from "node:test";
import assert from "node:assert/strict";
import {
  calculateChargeBalance,
  calculateReportCard,
  generateMonthlyCharges,
  isValidGrade,
  registerPayment,
  upsertGrade,
} from "../src/lib/school-academic-finance.mjs";

const assessments = [
  { id: 1, title: "Leitura", subjectId: 1, className: "3º ano · Turma A", termId: 1, weight: 1 },
  { id: 2, title: "Texto", subjectId: 1, className: "3º ano · Turma A", termId: 1, weight: 2 },
  { id: 3, title: "Matemática", subjectId: 2, className: "3º ano · Turma A", termId: 1, weight: 1 },
  { id: 4, title: "Outra turma", subjectId: 1, className: "4º ano · Turma A", termId: 1, weight: 1 },
  { id: 5, title: "Outro período", subjectId: 1, className: "3º ano · Turma A", termId: 2, weight: 1 },
];
const subjects = [
  { id: 1, name: "Língua Portuguesa" },
  { id: 2, name: "Matemática" },
];

test("validates grades on the zero-to-ten scale", () => {
  assert.equal(isValidGrade(0), true);
  assert.equal(isValidGrade(10), true);
  assert.equal(isValidGrade(10.1), false);
  assert.equal(isValidGrade(-0.1), false);
  assert.equal(isValidGrade(Number.NaN), false);
  assert.equal(isValidGrade("8"), false);
});

test("upserts one grade per student and assessment without creating duplicates", () => {
  const first = upsertGrade([], {
    id: 10, assessmentId: 1, studentId: 1, score: 7.25, feedback: "  bom  ", updatedAt: "2026-12-02",
  });
  const updated = upsertGrade(first, {
    id: 11, assessmentId: 1, studentId: 1, score: 8.5, feedback: "revisado", updatedAt: "2026-12-03",
  });
  assert.equal(updated.length, 1);
  assert.equal(updated[0].id, 10);
  assert.equal(updated[0].score, 8.5);
  assert.equal(updated[0].feedback, "revisado");
  assert.throws(() => upsertGrade(updated, {
    id: 12, assessmentId: 1, studentId: 1, score: 10.1,
  }), /between 0 and 10/);
});

test("calculates subject and overall weighted averages for one student, class and term", () => {
  const report = calculateReportCard({
    studentId: 1,
    className: "3º ano · Turma A",
    termId: 1,
    assessments,
    subjects,
    grades: [
      { id: 1, assessmentId: 1, studentId: 1, score: 8 },
      { id: 2, assessmentId: 2, studentId: 1, score: 9 },
      { id: 3, assessmentId: 3, studentId: 1, score: 6 },
      { id: 4, assessmentId: 4, studentId: 1, score: 10 },
      { id: 5, assessmentId: 1, studentId: 2, score: 2 },
    ],
  });
  assert.equal(report.subjects.length, 2);
  assert.deepEqual(report.subjects.map((item) => item.average), [8.67, 6]);
  assert.equal(report.overallAverage, 8);
  assert.equal(report.completedAssessments, 3);
  assert.equal(report.pendingAssessments, 0);
});

test("reports missing grades and never invents averages", () => {
  const report = calculateReportCard({
    studentId: 1, className: "3º ano · Turma A", termId: 1,
    assessments, subjects, grades: [],
  });
  assert.equal(report.overallAverage, null);
  assert.equal(report.completedAssessments, 0);
  assert.equal(report.pendingAssessments, 3);
  assert.deepEqual(report.subjects.map((item) => item.average), [null, null]);
  assert.deepEqual(report.subjects.map((item) => item.pendingAssessments), [2, 1]);
});

test("returns an empty report for an invalid student or term", () => {
  const report = calculateReportCard({
    studentId: 0, className: "3º ano · Turma A", termId: 1, assessments, subjects, grades: [],
  });
  assert.equal(report.subjects.length, 0);
  assert.equal(report.overallAverage, null);
});

test("generates one monthly tuition charge per active plan and competence", () => {
  const plans = [
    { id: 1, studentId: 10, student: "Estudante A", monthlyAmount: 480, dueDay: 10, discountAmount: 30, startCompetence: "2026-01", status: "Ativo" },
    { id: 2, studentId: 11, student: "Estudante B", monthlyAmount: 300, dueDay: 31, discountAmount: 0, startCompetence: "2027-01", status: "Ativo" },
    { id: 3, studentId: 12, student: "Estudante C", monthlyAmount: 500, dueDay: 15, discountAmount: 0, startCompetence: "2026-01", status: "Suspenso" },
  ];
  let id = 100;
  const december = generateMonthlyCharges(plans, [], "2026-12", () => id++);
  assert.equal(december.length, 1);
  assert.equal(december[0].amount, 450);
  assert.equal(december[0].due, "2026-12-10");
  assert.equal(december[0].competence, "2026-12");
  const repeated = generateMonthlyCharges(plans, december, "2026-12", () => id++);
  assert.equal(repeated.length, 1);
  assert.equal(repeated[0].id, december[0].id);
});

test("clamps a monthly due day to the last calendar day", () => {
  const [charge] = generateMonthlyCharges([
    { id: 1, studentId: 1, student: "A", monthlyAmount: 100, dueDay: 31, discountAmount: 0, startCompetence: "2026-01", status: "Ativo" },
  ], [], "2026-02", () => 1);
  assert.equal(charge.due, "2026-02-28");
});

test("does not generate invalid, inactive or fully discounted monthly plans", () => {
  const charges = generateMonthlyCharges([
    { id: 1, studentId: 1, student: "A", monthlyAmount: 100, dueDay: 10, discountAmount: 100, status: "Ativo" },
    { id: 2, studentId: 2, student: "B", monthlyAmount: 100, dueDay: 10, discountAmount: 0, status: "Suspenso" },
    { id: 3, studentId: 3, student: "C", monthlyAmount: -10, dueDay: 10, discountAmount: 0, status: "Ativo" },
  ], [], "2026-12", () => 1);
  assert.deepEqual(charges, []);
  assert.throws(() => generateMonthlyCharges([], [], "12/2026"), /YYYY-MM/);
});

test("registers partial and final payments and keeps a complete payment ledger", () => {
  const original = [{ id: 1, studentId: 1, student: "A", amount: 480, paidAmount: 0, status: "Em aberto" }];
  const first = registerPayment(original, [], {
    id: 11, chargeId: 1, amount: 180, paidAt: "2026-12-02", method: "PIX",
  });
  assert.equal(first.bills[0].status, "Parcial");
  assert.equal(first.balance, 300);
  assert.equal(first.payments.length, 1);
  const second = registerPayment(first.bills, first.payments, {
    id: 12, chargeId: 1, amount: 300, paidAt: "2026-12-03", method: "Transferência",
  });
  assert.equal(second.bills[0].status, "Recebido");
  assert.equal(second.balance, 0);
  assert.equal(second.payments.length, 2);
  assert.equal(calculateChargeBalance(second.bills[0]), 0);
  assert.equal(original[0].paidAmount, 0);
});

test("rejects overpayments, missing charges and invalid payment records", () => {
  const bills = [{ id: 1, student: "A", amount: 100, status: "Em aberto" }];
  assert.throws(() => registerPayment(bills, [], {
    id: 2, chargeId: 1, amount: 100.01, paidAt: "2026-12-02", method: "PIX",
  }), /exceeds/);
  assert.throws(() => registerPayment(bills, [], {
    id: 2, chargeId: 99, amount: 10, paidAt: "2026-12-02", method: "PIX",
  }), /not found/);
  assert.throws(() => registerPayment(bills, [], {
    id: 2, chargeId: 1, amount: 0, paidAt: "2026-12-02", method: "PIX",
  }), /greater than zero/);
});

test("derives charge balance from legacy paid status when paidAmount is absent", () => {
  assert.equal(calculateChargeBalance({ amount: 200, status: "Recebido" }), 0);
  assert.equal(calculateChargeBalance({ amount: 200, status: "Em aberto" }), 200);
});
