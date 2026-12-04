import test from "node:test";
import assert from "node:assert/strict";
import {
  calculateReportCard,
  resolveReportCardGrade,
  upsertGrade,
} from "../src/lib/school-academic-finance.mjs";

const assessments = [
  { id: 10, title: "Leitura", subjectId: 1, className: "3º ano · Turma A", termId: 1, weight: 1 },
  { id: 11, title: "Texto", subjectId: 1, className: "3º ano · Turma A", termId: 1, weight: 2 },
];
const subjects = [{ id: 1, name: "Língua Portuguesa" }];

test("report card grade resolver distinguishes valid, missing, ambiguous and invalid records", () => {
  const valid = { id: 1, assessmentId: 10, studentId: 1, score: 8.5, feedback: "Boa evolução." };
  assert.deepEqual(resolveReportCardGrade([valid], 1, 10), { status: "valid", grade: valid });
  assert.deepEqual(resolveReportCardGrade([], 1, 10), { status: "missing", grade: null });
  assert.deepEqual(resolveReportCardGrade([valid, { ...valid, id: 2 }], 1, 10), { status: "ambiguous", grade: null });
  assert.deepEqual(resolveReportCardGrade([{ ...valid, score: 11 }], 1, 10), { status: "invalid", grade: null });
});

test("grade upsert repairs duplicate legacy rows for the same student and assessment", () => {
  const source = [
    { id: 1, assessmentId: 10, studentId: 1, score: 7, feedback: "old", updatedAt: "2026-12-01" },
    { id: 2, assessmentId: 99, studentId: 1, score: 6, feedback: "", updatedAt: "2026-12-01" },
    { id: 3, assessmentId: 10, studentId: 1, score: 9, feedback: "duplicate", updatedAt: "2026-12-02" },
    { id: 4, assessmentId: 10, studentId: 2, score: 8, feedback: "", updatedAt: "2026-12-01" },
  ];
  const before = structuredClone(source);

  const updated = upsertGrade(source, {
    id: 5, assessmentId: 10, studentId: 1, score: 8.25,
    feedback: "  correção conferida  ", updatedAt: "2026-12-04",
  });

  assert.deepEqual(source, before, "upsert must not mutate its source collection");
  assert.equal(updated.length, 3, "only duplicate rows for the same student/assessment are removed");
  assert.deepEqual(updated.map((item) => item.id), [1, 2, 4]);
  assert.equal(updated[0].score, 8.25);
  assert.equal(updated[0].feedback, "correção conferida");
  assert.equal(updated[0].updatedAt, "2026-12-04");
  assert.equal(updated[1].assessmentId, 99);
  assert.equal(updated[2].studentId, 2);
});

test("report card fails closed when duplicate grade rows make one assessment ambiguous", () => {
  const report = calculateReportCard({
    studentId: 1,
    className: "3º ano · Turma A",
    termId: 1,
    assessments,
    subjects,
    grades: [
      { id: 1, assessmentId: 10, studentId: 1, score: 8 },
      { id: 2, assessmentId: 10, studentId: 1, score: 9 },
      { id: 3, assessmentId: 11, studentId: 1, score: 10 },
    ],
  });

  assert.equal(report.subjects[0].average, 10);
  assert.equal(report.subjects[0].completedAssessments, 1);
  assert.equal(report.subjects[0].pendingAssessments, 1);
  assert.equal(report.overallAverage, 10);
  assert.equal(report.completedAssessments, 1);
  assert.equal(report.pendingAssessments, 1);
});

test("report card does not treat identical duplicate grades as two valid assessment results", () => {
  const report = calculateReportCard({
    studentId: 1,
    className: "3º ano · Turma A",
    termId: 1,
    assessments: [assessments[0]],
    subjects,
    grades: [
      { id: 1, assessmentId: 10, studentId: 1, score: 8 },
      { id: 2, assessmentId: 10, studentId: 1, score: 8 },
    ],
  });

  assert.equal(report.overallAverage, null);
  assert.equal(report.completedAssessments, 0);
  assert.equal(report.pendingAssessments, 1);
  assert.equal(report.subjects[0].average, null);
});

test("report card ignores invalid or cross-student grade rows without borrowing another grade", () => {
  const report = calculateReportCard({
    studentId: 1,
    className: "3º ano · Turma A",
    termId: 1,
    assessments: [assessments[0]],
    subjects,
    grades: [
      { id: 1, assessmentId: 10, studentId: 2, score: 10 },
      { id: 2, assessmentId: 10, studentId: 1, score: 12 },
    ],
  });

  assert.equal(report.overallAverage, null);
  assert.equal(report.pendingAssessments, 1);
  assert.equal(report.subjects[0].pendingAssessments, 1);
});
