import test from "node:test";
import assert from "node:assert/strict";
import {
  assignStudentToClass,
  buildClassDailyAttendance,
  confirmSchoolEnrollment,
  createSchoolClass,
  createSchoolSubject,
  getAttendanceSummary,
  getMonthlyAttendanceSummary,
  getClassesAssignedToStaff,
  setSchoolClassStatus,
  getStudentTaskSubmission,
  recordAttendance,
  upsertTaskSubmission,
} from "../src/lib/school-registry.mjs";

const classes = [
  { id: 1, name: "3º ano · Turma A", stage: "Ensino Fundamental", year: 2026, shift: "Matutino", room: "A1", capacity: 2, status: "Ativa" },
  { id: 2, name: "4º ano · Turma A", stage: "Ensino Fundamental", year: 2026, shift: "Vespertino", room: "A2", status: "Ativa" },
];
const students = [
  { id: 1, name: "Student A", classId: 1, className: "3º ano · Turma A", status: "Ativo" },
  { id: 2, name: "Student B", classId: 1, className: "3º ano · Turma A", status: "Ativa" },
];

test("records a task submission for one student without changing the shared assignment", () => {
  const first = upsertTaskSubmission([], {
    id: 10, taskId: 3, studentId: 1, classId: 2, className: "3º ano · Turma A",
    status: "Entregue", submittedAt: "2026-12-02", feedback: "",
  });
  const second = upsertTaskSubmission(first, {
    id: 11, taskId: 3, studentId: 2, classId: 2, className: "3º ano · Turma A",
    status: "Pendente", submittedAt: "", feedback: "",
  });
  assert.equal(second.length, 2);
  assert.equal(getStudentTaskSubmission(second, 3, 1).status, "Entregue");
  assert.equal(getStudentTaskSubmission(second, 3, 2).status, "Pendente");
  assert.equal(getStudentTaskSubmission(second, 3, 3), null);
});

test("updates an existing student submission without creating duplicates", () => {
  const first = upsertTaskSubmission([], {
    id: 10, taskId: 3, studentId: 1, classId: 2, className: "3º ano · Turma A",
    status: "Entregue", submittedAt: "2026-12-02", feedback: "",
  });
  const updated = upsertTaskSubmission(first, {
    id: 11, taskId: 3, studentId: 1, classId: 2, className: "3º ano · Turma A",
    status: "Corrigida", submittedAt: "2026-12-02", feedback: "Boa resolução",
  });
  assert.equal(updated.length, 1);
  assert.equal(updated[0].id, 10);
  assert.equal(updated[0].status, "Corrigida");
  assert.equal(updated[0].feedback, "Boa resolução");
});

test("rejects submissions with invalid identifiers, status or date", () => {
  assert.throws(() => upsertTaskSubmission([], {
    id: 1, taskId: 2, studentId: 1, classId: 2, className: "3A",
    status: "Concluído", submittedAt: "2026-12-02", feedback: "",
  }), /valid task/);
  assert.throws(() => upsertTaskSubmission([], {
    id: 1, taskId: 2, studentId: 1, classId: 2, className: "3A",
    status: "Entregue", submittedAt: "02/12/2026", feedback: "",
  }), /valid task/);
});

test("creates a class with normalized metadata and optional capacity", () => {
  const created = createSchoolClass(classes, {
    id: 3, name: " G2 · Turma B ", stage: "Educação Infantil · G2",
    year: 2027, shift: "Matutino", room: "Sala 2", capacity: 18,
  });
  assert.equal(created.length, 3);
  assert.deepEqual(created[2], {
    id: 3, name: "G2 · Turma B", stage: "Educação Infantil · G2",
    year: 2027, shift: "Matutino", room: "Sala 2", capacity: 18, status: "Ativa",
  });
});

test("rejects duplicate class names in the same year and malformed capacity", () => {
  assert.throws(() => createSchoolClass(classes, {
    id: 3, name: "3º ANO · TURMA A", stage: "Ensino Fundamental", year: 2026,
  }), /already exists/);
  assert.throws(() => createSchoolClass(classes, {
    id: 3, name: "G2", stage: "Educação Infantil", year: 2027, capacity: 0,
  }), /capacity/);
  assert.throws(() => createSchoolClass(classes, {
    id: 1, name: "G2 · Turma A", stage: "Educação Infantil", year: 2027,
  }), /identifier already exists/);
});

test("does not inactivate a class while active students remain assigned", () => {
  assert.throws(() => setSchoolClassStatus(classes, students, 1, "Inativa"), /Transfer active students/);
  const nextStudents = students.map((student) => ({ ...student, status: "Transferido" }));
  const updated = setSchoolClassStatus(classes, nextStudents, 1, "Inativa");
  assert.equal(updated.find((item) => item.id === 1).status, "Inativa");
  assert.equal(classes.find((item) => item.id === 1).status, "Ativa");
});

test("resolves only active classes assigned to the exact staff profile", () => {
  const staff = [
    { id: 1, name: "Teacher One", role: "Docente", status: "Ativa", assignedClassIds: [1] },
    { id: 2, name: "Teacher Two", role: "Docente", status: "Ativa", assignedClassIds: [2] },
    { id: 3, name: "Former Teacher", role: "Docente", status: "Inativa", assignedClassIds: [1, 2] },
  ];
  assert.deepEqual(getClassesAssignedToStaff(classes, staff, 1).map((item) => item.id), [1]);
  assert.deepEqual(getClassesAssignedToStaff(classes, staff, 2).map((item) => item.id), [2]);
  assert.deepEqual(getClassesAssignedToStaff(classes, staff, 3), []);
  assert.deepEqual(getClassesAssignedToStaff(classes, staff, 99), []);
});

test("creates a curricular subject by name and stage", () => {
  const subjects = createSchoolSubject([], {
    id: 1, name: "Artes", stage: "Ensino Fundamental", weeklyHours: 2,
  });
  assert.deepEqual(subjects[0], {
    id: 1, name: "Artes", stage: "Ensino Fundamental", weeklyHours: 2, status: "Ativa",
  });
});

test("rejects duplicate subjects in the same stage and invalid workloads", () => {
  const subjects = [{ id: 1, name: "Artes", stage: "Ensino Fundamental", weeklyHours: 2 }];
  assert.throws(() => createSchoolSubject(subjects, {
    id: 2, name: " ARTES ", stage: "Ensino Fundamental", weeklyHours: 3,
  }), /already exists/);
  assert.throws(() => createSchoolSubject(subjects, {
    id: 2, name: "Artes", stage: "Educação Infantil", weeklyHours: 0,
  }), /weekly hours/);
});

test("confirms an enrollment only after document review and creates one linked student", () => {
  const enrollments = [{
    id: 8, name: "New student", stage: "Ensino Fundamental", classId: 2,
    className: "4º ano · Turma A", status: "Aguardando conferência",
    documents: "4 de 4", documentsRequired: 4, documentsReceived: 4,
  }];
  const result = confirmSchoolEnrollment(enrollments, students, classes, 8, 9, "2026-12-02");
  assert.equal(result.students.length, 3);
  assert.deepEqual(result.students[2], {
    id: 9, name: "New student", className: "4º ano · Turma A", classId: 2,
    enrollmentId: 8, status: "Ativo",
  });
  assert.equal(result.enrollments[0].status, "Matrícula confirmada");
  assert.equal(result.enrollments[0].studentId, 9);
  assert.equal(result.enrollments[0].confirmedAt, "2026-12-02");
});

test("reads legacy enrollment document counters from the existing text field", () => {
  const legacyEnrollment = [{
    id: 12, name: "Legacy candidate", stage: "Ensino Fundamental",
    classId: 2, className: "4º ano · Turma A",
    status: "Aguardando conferência", documents: "4 de 4",
  }];
  const result = confirmSchoolEnrollment(legacyEnrollment, students, classes, 12, 13, "2026-12-02");
  assert.equal(result.enrollments[0].status, "Matrícula confirmada");
  assert.equal(result.enrollments[0].documentsReceived, undefined);
  assert.equal(result.students[2].enrollmentId, 12);
});

test("blocks enrollment confirmation with missing documents or no active class", () => {
  const incomplete = [{
    id: 8, name: "New student", stage: "Ensino Fundamental", classId: 2,
    className: "3º ano · Turma A", status: "Aguardando conferência",
    documents: "2 de 4", documentsRequired: 4, documentsReceived: 2,
  }];
  assert.throws(() => confirmSchoolEnrollment(incomplete, students, classes, 8, 9, "2026-12-02"), /documents/);
  const reviewed = [{ ...incomplete[0], documents: "4 de 4", documentsReceived: 4 }];
  assert.throws(() => confirmSchoolEnrollment(reviewed, students, classes.map((item) => ({ ...item, status: "Inativa" })), 8, 9, "2026-12-02"), /active class/);
});

test("prevents confirming the same enrollment twice or using a duplicate student id", () => {
  const enrollment = [{
    id: 8, name: "New student", stage: "Ensino Fundamental", classId: 2,
    className: "3º ano · Turma A", status: "Aguardando conferência",
    documents: "4 de 4", documentsRequired: 4, documentsReceived: 4,
  }];
  const confirmed = confirmSchoolEnrollment(enrollment, students, classes, 8, 9, "2026-12-02");
  assert.throws(() => confirmSchoolEnrollment(confirmed.enrollments, confirmed.students, classes, 8, 10, "2026-12-02"), /already been confirmed/);
  assert.throws(() => confirmSchoolEnrollment(enrollment, students, classes, 8, 1, "2026-12-02"), /identifier already exists/);
});

test("assigns a student by canonical class id and preserves other students", () => {
  const next = assignStudentToClass(students, classes, 1, 2);
  assert.equal(next[0].classId, 2);
  assert.equal(next[0].className, "4º ano · Turma A");
  assert.deepEqual(next[1], students[1]);
  assert.throws(() => assignStudentToClass(students, classes, 99, 1), /Student not found/);
  assert.throws(() => assignStudentToClass(students, classes.map((item) => ({ ...item, status: "Inativa" })), 1, 1), /Active class/);
});

test("prevents assignment beyond the class capacity", () => {
  const fullStudents = [...students, { id: 3, name: "Student C", className: "2º ano · Turma B", status: "Ativo" }];
  assert.throws(() => assignStudentToClass(fullStudents, classes, 3, 1), /capacity has been reached/);
});

test("records one attendance entry per student and date, updating instead of duplicating", () => {
  const first = recordAttendance([], {
    id: 10, studentId: 1, student: "Student A", classId: 1,
    className: "3º ano · Turma A", date: "2026-12-02", status: "Presente",
  });
  const updated = recordAttendance(first, {
    id: 11, studentId: 1, student: "Student A", classId: 1,
    className: "3º ano · Turma A", date: "2026-12-02", status: "Falta justificada",
  });
  assert.equal(updated.length, 1);
  assert.equal(updated[0].id, 10);
  assert.equal(updated[0].status, "Falta justificada");
});

test("preserves attendance history across different dates", () => {
  const first = recordAttendance([], {
    id: 10, studentId: 1, student: "Student A", classId: 1,
    className: "3º ano · Turma A", date: "2026-12-01", status: "Presente",
  });
  const second = recordAttendance(first, {
    id: 11, studentId: 1, student: "Student A", classId: 1,
    className: "3º ano · Turma A", date: "2026-12-02", status: "Atrasado",
  });
  assert.equal(second.length, 2);
  assert.deepEqual(second.map((item) => item.date), ["2026-12-01", "2026-12-02"]);
});

test("rejects invalid attendance status, student, class and date", () => {
  assert.throws(() => recordAttendance([], {
    id: 1, studentId: 1, student: "Student", classId: 1,
    className: "Class", date: "02/12/2026", status: "Presente",
  }), /valid date/);
});

test("builds daily attendance from the class roster with explicit unmarked rows", () => {
  const attendance = [{
    id: 10, studentId: 1, student: "Student A", classId: 1,
    className: "3º ano · Turma A", date: "2026-12-02", status: "Presente",
  }];
  const rows = buildClassDailyAttendance(attendance, students, classes[0], "2026-12-02");
  assert.equal(rows.length, 2);
  assert.equal(rows.find((item) => item.studentId === 1).status, "Presente");
  assert.equal(rows.find((item) => item.studentId === 2).status, "Sem registro");
});

test("summarizes daily attendance without counting other dates or classes", () => {
  const attendance = [
    { id: 1, studentId: 1, student: "A", classId: 1, className: "3A", date: "2026-12-02", status: "Presente" },
    { id: 2, studentId: 2, student: "B", classId: 1, className: "3A", date: "2026-12-02", status: "Falta" },
    { id: 3, studentId: 3, student: "C", classId: 1, className: "3A", date: "2026-12-02", status: "Atrasado" },
    { id: 4, studentId: 4, student: "D", classId: 2, className: "4A", date: "2026-12-02", status: "Presente" },
    { id: 5, studentId: 5, student: "E", classId: 1, className: "3A", date: "2026-12-01", status: "Presente" },
  ];
  const summary = getAttendanceSummary(attendance, { classId: 1, date: "2026-12-02" });
  assert.equal(summary.total, 3);
  assert.equal(summary.present, 1);
  assert.equal(summary.absent, 1);
  assert.equal(summary.late, 1);
  assert.equal(summary.attendanceRate, 33);
});

test("summarizes monthly attendance by active student, class and recorded dates only", () => {
  const monthlyAttendance = [
    { id: 1, studentId: 1, student: "Student A", classId: 1, className: classes[0].name, date: "2026-12-01", status: "Presente" },
    { id: 2, studentId: 1, student: "Student A", classId: 1, className: classes[0].name, date: "2026-12-02", status: "Presente" },
    { id: 3, studentId: 1, student: "Student A", classId: 1, className: classes[0].name, date: "2026-12-02", status: "Falta justificada" },
    { id: 4, studentId: 2, student: "Student B", classId: 1, className: classes[0].name, date: "2026-12-02", status: "Falta" },
    { id: 5, studentId: 2, student: "Student B", classId: 1, className: classes[0].name, date: "2026-12-03", status: "Atrasado" },
    { id: 6, studentId: 3, student: "Student C", classId: 1, className: classes[0].name, date: "2026-12-04", status: "Presente" },
    { id: 7, studentId: 1, student: "Student A", classId: 1, className: classes[0].name, date: "2026-11-30", status: "Presente" },
    { id: 8, studentId: 3, student: "Student C", classId: 2, className: classes[1].name, date: "2026-12-02", status: "Presente" },
  ];
  const roster = [
    ...students,
    { id: 3, name: "Student C", classId: 1, className: classes[0].name, status: "Inativo" },
  ];
  const summary = getMonthlyAttendanceSummary(monthlyAttendance, roster, {
    classId: 1, className: classes[0].name, month: "2026-12",
  });

  assert.equal(summary.month, "2026-12");
  assert.equal(summary.total, 4);
  assert.equal(summary.daysWithRecords, 3);
  assert.equal(summary.studentsWithRecords, 2);
  assert.equal(summary.present, 1);
  assert.equal(summary.absent, 1);
  assert.equal(summary.excused, 1);
  assert.equal(summary.late, 1);
  assert.equal(summary.attendanceRate, 25);
  assert.equal(summary.students.length, 2);
  assert.deepEqual(summary.students.map((item) => item.student), ["Student A", "Student B"]);
  assert.equal(summary.students[0].total, 2);
  assert.equal(summary.students[0].excused, 1);
  assert.equal(summary.students[0].attendanceRate, 50);
  assert.equal(summary.students[1].lastRecordedDate, "2026-12-03");
});

test("keeps legacy attendance records in monthly summaries when class and student names match", () => {
  const summary = getMonthlyAttendanceSummary([
    { id: 1, student: "Student A", className: classes[0].name, date: "2026-12-02", status: "Presente" },
  ], [students[0]], { classId: 1, className: classes[0].name, month: "2026-12" });

  assert.equal(summary.total, 1);
  assert.equal(summary.present, 1);
  assert.equal(summary.daysWithRecords, 1);
  assert.equal(summary.students[0].studentId, 1);
});

test("returns an empty monthly summary for invalid periods or missing class scope", () => {
  const attendance = [{ id: 1, studentId: 1, student: "Student A", classId: 1, className: classes[0].name, date: "2026-12-02", status: "Presente" }];
  const invalidMonth = getMonthlyAttendanceSummary(attendance, students, {
    classId: 1, className: classes[0].name, month: "2026-13",
  });
  const missingScope = getMonthlyAttendanceSummary(attendance, students, {
    classId: 1, month: "2026-12",
  });

  assert.equal(invalidMonth.total, 0);
  assert.equal(invalidMonth.students.length, 0);
  assert.equal(missingScope.total, 0);
  assert.equal(missingScope.attendanceRate, 0);
});
