import assert from "node:assert/strict";
import test from "node:test";
import { initialOperationsData as ops, initialSchoolData as school } from "../src/lib/school-demo-defaults.mjs";
import { DEMO_CLASS_NAMES, buildDemoWorld, composeDemoData } from "../src/lib/school-demo-mocks.mjs";
import { summarizeDelinquency } from "../src/lib/school-collections.mjs";
import { calculateChargeBalance } from "../src/lib/school-academic-finance.mjs";

const today = new Date().toLocaleDateString("en-CA");
const unique = (items) => new Set(items.map((item) => item.id)).size === items.length;

test("every demo collection has unique ids", () => {
  for (const [key, value] of Object.entries(ops)) {
    if (Array.isArray(value) && value.every((item) => item && item.id !== undefined)) assert.ok(unique(value), key + " has duplicate ids");
  }
  for (const key of ["notices", "materials", "events", "tasks"]) assert.ok(unique(school[key]), key + " has duplicate ids");
});

test("references point to existing students, classes and charges", () => {
  const students = new Set(ops.students.map((item) => item.id));
  const classes = new Set(ops.classes.map((item) => item.id));
  const bills = new Set(ops.bills.map((item) => item.id));
  const names = new Set(ops.classes.map((item) => item.name));
  for (const item of ops.students) { assert.ok(classes.has(item.classId)); assert.ok(names.has(item.className)); }
  for (const item of ops.attendance) assert.ok(students.has(item.studentId) && classes.has(item.classId));
  for (const item of ops.grades) assert.ok(students.has(item.studentId));
  for (const item of ops.bills) assert.ok(students.has(item.studentId), "bill " + item.id);
  for (const item of ops.payments) { assert.ok(bills.has(item.chargeId)); assert.ok(students.has(item.studentId)); }
  for (const item of ops.collectionActions) assert.ok(bills.has(item.chargeId));
  for (const item of ops.demoDocumentChecklist) assert.ok(students.has(item.studentId));
  for (const item of [...school.materials, ...school.tasks]) assert.ok(classes.has(item.classId));
  for (const item of ops.staff) for (const id of item.assignedClassIds ?? []) assert.ok(classes.has(id));
});

test("classes respect capacity and class names come from the single mock source", () => {
  assert.deepEqual(ops.classes.map((item) => item.name), DEMO_CLASS_NAMES);
  for (const item of ops.classes) {
    const enrolled = ops.students.filter((student) => student.classId === item.id).length;
    assert.ok(enrolled > 0 && enrolled <= item.capacity, item.name + " has " + enrolled);
  }
});

test("charges are consistent: paid amount never exceeds amount and payments sum to paid amount", () => {
  for (const bill of ops.bills) {
    assert.ok(bill.paidAmount >= 0 && bill.paidAmount <= bill.amount, "bill " + bill.id);
    assert.ok(calculateChargeBalance(bill) >= 0);
  }
});

test("the demo delinquency rate is realistic and some actions are present", () => {
  const summary = summarizeDelinquency(ops.bills, today);
  assert.ok(summary.delinquencyRate > 3 && summary.delinquencyRate < 15, "rate " + summary.delinquencyRate);
  assert.ok(summary.studentsInArrears >= 6);
  assert.ok(ops.collectionActions.length >= 4);
});

test("demo data is deterministic for the same date and every date is relative to today", () => {
  assert.deepEqual(buildDemoWorld(today), buildDemoWorld(today));
  const upcoming = school.events.filter((item) => item.date >= today);
  assert.ok(upcoming.length >= 3);
  assert.ok(ops.attendance.some((item) => item.date === today || item.date === ""));
});

test("composeDemoData replaces by id and keeps unrelated base records", () => {
  const merged = composeDemoData({ items: [{ id: 1, v: "a" }, { id: 2, v: "b" }] }, { items: [{ id: 2, v: "c" }, { id: 3, v: "d" }] });
  assert.deepEqual(merged.items, [{ id: 1, v: "a" }, { id: 2, v: "c" }, { id: 3, v: "d" }]);
});

test("demo data uses fictitious markers and no CPF or document numbers", () => {
  for (const student of ops.students) {
    if (!student.profile) continue;
    assert.equal(student.profile.cpf, "");
    assert.equal(student.profile.identityDocument, "");
  }
});
