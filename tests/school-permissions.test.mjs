import test from "node:test";
import assert from "node:assert/strict";
import { canPerformSchoolAction, isSchoolMembership } from "../src/lib/school-access.ts";

const active = (role, extras = {}) => ({
  authenticatedUserId: "user-1",
  requestedSchoolSlug: "pincelmagico",
  membership: { userId: "user-1", schoolSlug: "pincelmagico", role, status: "active" },
  ...extras,
});

test("recognizes every operational school role and rejects unknown roles", () => {
  for (const role of ["school_admin", "secretary", "coordinator", "teacher", "finance", "librarian", "operations", "student", "guardian"]) {
    assert.equal(isSchoolMembership(active(role).membership), true, role);
  }
  assert.equal(isSchoolMembership(active("owner").membership), false);
});

test("school administrator retains all school permissions", () => {
  assert.equal(canPerformSchoolAction(active("school_admin"), "finance.manage"), true);
  assert.equal(canPerformSchoolAction(active("school_admin"), "members.manage"), true);
  assert.equal(canPerformSchoolAction(active("school_admin"), "assets.manage"), true);
});

test("secretary manages enrollment and documents but cannot change finance records", () => {
  assert.equal(canPerformSchoolAction(active("secretary"), "enrollments.manage"), true);
  assert.equal(canPerformSchoolAction(active("secretary"), "documents.manage"), true);
  assert.equal(canPerformSchoolAction(active("secretary"), "finance.manage"), false);
});

test("coordinator and teacher access class-scoped information only for assigned classes", () => {
  const coordinator = active("coordinator", { assignedClassIds: ["class-a"] });
  assert.equal(canPerformSchoolAction(coordinator, "attendance.manage", { classId: "class-a" }), true);
  assert.equal(canPerformSchoolAction(coordinator, "attendance.manage", { classId: "class-b" }), false);
  assert.equal(canPerformSchoolAction(active("teacher"), "students.read", { classId: "class-a" }), false);
  assert.equal(canPerformSchoolAction(active("teacher", { assignedClassIds: ["class-a"] }), "students.read", { classId: "class-a" }), true);
});

test("curriculum reads and management are limited to academic roles", () => {
  assert.equal(canPerformSchoolAction(active("school_admin"), "academic.subjects.manage"), true);
  assert.equal(canPerformSchoolAction(active("coordinator"), "academic.subjects.manage"), true);
  assert.equal(canPerformSchoolAction(active("teacher"), "academic.subjects.read"), true);
  assert.equal(canPerformSchoolAction(active("teacher"), "academic.subjects.manage"), false);
  assert.equal(canPerformSchoolAction(active("secretary"), "academic.subjects.read"), true);
  assert.equal(canPerformSchoolAction(active("secretary"), "academic.subjects.manage"), false);
  assert.equal(canPerformSchoolAction(active("finance"), "academic.subjects.read"), false);
});

test("assessment and grade permissions are limited to assigned classes", () => {
  const teacher = active("teacher", { assignedClassIds: ["class-a"] });
  const coordinator = active("coordinator", { assignedClassIds: ["class-a"] });
  assert.equal(canPerformSchoolAction(teacher, "academic.assessments.manage", { classId: "class-a" }), true);
  assert.equal(canPerformSchoolAction(teacher, "academic.grades.manage", { classId: "class-b" }), false);
  assert.equal(canPerformSchoolAction(coordinator, "academic.report.read", { classId: "class-a" }), true);
  assert.equal(canPerformSchoolAction(active("finance"), "academic.grades.read"), false);
});

test("student and guardian report-card reads require their exact student link", () => {
  const student = active("student", { studentProfileIds: ["student-a"] });
  const guardian = active("guardian", { linkedStudentIds: ["student-a"] });
  assert.equal(canPerformSchoolAction(student, "academic.report.self.read", { studentId: "student-a" }), true);
  assert.equal(canPerformSchoolAction(student, "academic.report.self.read", { studentId: "student-b" }), false);
  assert.equal(canPerformSchoolAction(guardian, "academic.report.linked.read", { studentId: "student-a" }), true);
  assert.equal(canPerformSchoolAction(guardian, "academic.report.linked.read", { studentId: "student-b" }), false);
  assert.equal(canPerformSchoolAction(guardian, "academic.grades.manage"), false);
});

test("finance and librarian roles are limited to their operational domains", () => {
  assert.equal(canPerformSchoolAction(active("finance"), "finance.manage"), true);
  assert.equal(canPerformSchoolAction(active("finance"), "students.read"), false);
  assert.equal(canPerformSchoolAction(active("librarian"), "library.manage"), true);
  assert.equal(canPerformSchoolAction(active("librarian"), "documents.read"), false);
  assert.equal(canPerformSchoolAction(active("operations"), "assets.manage"), true);
  assert.equal(canPerformSchoolAction(active("operations"), "finance.read"), false);
});

test("student permissions require the exact linked student profile", () => {
  const student = active("student", { studentProfileIds: ["student-1"] });
  assert.equal(canPerformSchoolAction(student, "assignments.self.read", { studentId: "student-1" }), true);
  assert.equal(canPerformSchoolAction(student, "assignments.self.read", { studentId: "student-2" }), false);
  assert.equal(canPerformSchoolAction(student, "assignments.self.read"), false);
  assert.equal(canPerformSchoolAction(student, "assignments.linked.read", { studentId: "student-1" }), false);
});

test("guardian can read only explicitly linked student records and cannot manage them", () => {
  const guardian = active("guardian", { linkedStudentIds: ["student-a"] });
  assert.equal(canPerformSchoolAction(guardian, "attendance.linked.read", { studentId: "student-a" }), true);
  assert.equal(canPerformSchoolAction(guardian, "attendance.linked.read", { studentId: "student-b" }), false);
  assert.equal(canPerformSchoolAction(guardian, "finance.linked.read", { studentId: "student-a" }), true);
  assert.equal(canPerformSchoolAction(guardian, "finance.manage"), false);
  assert.equal(canPerformSchoolAction(guardian, "documents.linked.read"), false);
});

test("permission checks fail closed for inactive or cross-school membership", () => {
  const suspended = active("school_admin", { membership: { userId: "user-1", schoolSlug: "pincelmagico", role: "school_admin", status: "suspended" } });
  const foreign = active("school_admin", { membership: { userId: "user-1", schoolSlug: "other-school", role: "school_admin", status: "active" } });
  assert.equal(canPerformSchoolAction(suspended, "members.manage"), false);
  assert.equal(canPerformSchoolAction(foreign, "members.manage"), false);
});