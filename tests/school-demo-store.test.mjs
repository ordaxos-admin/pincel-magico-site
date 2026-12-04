import test from "node:test";
import assert from "node:assert/strict";
import { initialOperationsData, initialSchoolData } from "../src/lib/school-demo-defaults.mjs";
import {
  SCHOOL_DEMO_STORAGE_KEY,
  LEGACY_PORTAL_STORAGE_KEY,
  LEGACY_OPERATIONS_STORAGE_KEY,
  ensureSchoolDemoStore,
  parseSchoolDemoStore,
  writeSchoolDemoSection,
  appendSchoolAuditEventToStore,
} from "../src/lib/school-demo-store.mjs";

class MemoryStorage {
  values = new Map();
  setItemCalls = 0;
  getItem(key) { return this.values.has(key) ? this.values.get(key) : null; }
  setItem(key, value) { this.setItemCalls += 1; this.values.set(key, String(value)); }
  removeItem(key) { this.values.delete(key); }
  keys() { return [...this.values.keys()]; }
}

const defaults = {
  school: {
    tasks: [{ id: 1, title: "Default task", subject: "Demo", due: "2026-12-10", done: false }],
    notices: [{ id: 1, title: "Default notice", body: "Default", audience: "All", date: "Today" }],
    materials: [],
    events: [],
  },
  operations: {
    students: [{ id: 1, name: "Default student", className: "3A", status: "Active" }],
    staff: [], enrollments: [], attendance: [], bills: [], books: [], assets: [], plans: [], messages: [],
  },
};

test("uses seed defaults on first installation without legacy data", () => {
  const storage = new MemoryStorage();
  const snapshot = ensureSchoolDemoStore(storage, defaults);

  assert.deepEqual(snapshot.school.tasks, defaults.school.tasks);
  assert.deepEqual(snapshot.school.notices, defaults.school.notices);
  assert.deepEqual(snapshot.school.materials, defaults.school.materials);
  assert.deepEqual(snapshot.school.events, defaults.school.events);
  assert.deepEqual(storage.keys(), [SCHOOL_DEMO_STORAGE_KEY]);
});

test("first canonical store includes academic, tuition and payment defaults", () => {
  const storage = new MemoryStorage();
  const snapshot = ensureSchoolDemoStore(storage, {
    school: initialSchoolData,
    operations: initialOperationsData,
  });

  assert.equal(snapshot.operations.billingPlans.length, initialOperationsData.billingPlans.length);
  assert.equal(
    snapshot.operations.bills.filter((item) => item.category === "Mensalidade").length,
    initialOperationsData.bills.filter((item) => item.category === "Mensalidade").length,
  );
  assert.equal(snapshot.operations.payments.length, initialOperationsData.payments.length);
  assert.ok(snapshot.operations.academicTerms.length > 0);
  assert.ok(snapshot.operations.subjects.length > 0);
  assert.ok(snapshot.operations.assessments.length > 0);
  assert.ok(snapshot.operations.grades.length > 0);
  assert.ok(snapshot.operations.classes.length > 0);
  assert.deepEqual(snapshot.operations.documents, []); // Reserved for private storage receipts.
  assert.equal(snapshot.operations.demoDocumentChecklist.length, initialOperationsData.demoDocumentChecklist.length);
  assert.deepEqual(snapshot.operations.auditEvents, []);
  assert.deepEqual(snapshot.operations.taskSubmissions, initialOperationsData.taskSubmissions);
  assert.ok(snapshot.operations.classes.length > 0);
  assert.ok(snapshot.operations.enrollments.every((item) => Number.isInteger(item.documentsRequired)));
  assert.deepEqual(storage.keys(), [SCHOOL_DEMO_STORAGE_KEY]);
});

test("student profile, health, emergency contacts, pickup permissions and image consent persist in the canonical store", () => {
  const storage = new MemoryStorage();
  const defaults = { school: initialSchoolData, operations: initialOperationsData };
  const seeded = ensureSchoolDemoStore(storage, defaults);
  const student = seeded.operations.students.find((item) => item.id === 1);
  assert.ok(student?.profile);

  const profile = {
    ...student.profile,
    health: { ...student.profile.health, allergies: "Amendoim (exemplo atualizado)" },
    emergencyContacts: [
      ...student.profile.emergencyContacts,
      { id: 3, name: "Contato de demonstração", relationship: "Tia", phone: "(71) 0000-0003" },
    ],
    authorizedPickup: ["Ana Matos · Mãe"],
    imageConsentStatus: "revoked",
    imageConsentUpdatedAt: "2026-12-04",
  };
  const students = seeded.operations.students.map((item) =>
    item.id === student.id ? { ...item, profile } : item,
  );
  writeSchoolDemoSection(storage, "operations", { students }, defaults);

  const reloaded = ensureSchoolDemoStore(storage, defaults);
  const saved = reloaded.operations.students.find((item) => item.id === 1)?.profile;
  assert.equal(saved.health.allergies, "Amendoim (exemplo atualizado)");
  assert.equal(saved.emergencyContacts.length, 3);
  assert.equal(saved.authorizedPickup.length, 1);
  assert.equal(saved.imageConsentStatus, "revoked");
  assert.equal(saved.imageConsentUpdatedAt, "2026-12-04");
  assert.equal(reloaded.operations.billingPlans.length, seeded.operations.billingPlans.length);
  assert.equal(reloaded.operations.bills.length, seeded.operations.bills.length);
});

test("academic grade writes preserve the financial ledger and shared school records", () => {
  const storage = new MemoryStorage();
  const seeded = ensureSchoolDemoStore(storage, {
    school: initialSchoolData,
    operations: initialOperationsData,
  });
  const nextGrades = [...seeded.operations.grades, {
    id: 99, assessmentId: 4, studentId: 1, score: 8, feedback: "Demo", updatedAt: "2026-12-02",
  }];
  writeSchoolDemoSection(storage, "operations", { grades: nextGrades }, {
    school: initialSchoolData,
    operations: initialOperationsData,
  });
  const saved = parseSchoolDemoStore(storage.getItem(SCHOOL_DEMO_STORAGE_KEY));

  assert.equal(saved.operations.grades.length, seeded.operations.grades.length + 1);
  assert.equal(saved.operations.billingPlans.length, initialOperationsData.billingPlans.length);
  assert.equal(saved.operations.bills.length, seeded.operations.bills.length);
  assert.equal(saved.operations.payments.length, initialOperationsData.payments.length);
  assert.equal(saved.school.tasks.length, initialSchoolData.tasks.length);
});

test("persists individual task submissions without changing shared tasks, enrollment or finance records", () => {
  const storage = new MemoryStorage();
  const seeded = ensureSchoolDemoStore(storage, {
    school: initialSchoolData,
    operations: initialOperationsData,
  });
  const submission = {
    id: 900, taskId: seeded.school.tasks[0].id, studentId: 1, classId: 2,
    className: "3º ano · Turma A", status: "Entregue", submittedAt: "2026-12-02", feedback: "",
  };
  writeSchoolDemoSection(storage, "operations", {
    taskSubmissions: [submission],
  }, { school: initialSchoolData, operations: initialOperationsData });

  const saved = parseSchoolDemoStore(storage.getItem(SCHOOL_DEMO_STORAGE_KEY));
  assert.deepEqual(saved.operations.taskSubmissions, [submission]);
  assert.deepEqual(saved.school.tasks, seeded.school.tasks);
  assert.deepEqual(saved.operations.enrollments, seeded.operations.enrollments);
  assert.deepEqual(saved.operations.bills, seeded.operations.bills);
  assert.deepEqual(saved.operations.billingPlans, seeded.operations.billingPlans);
});

test("persists enrollment confirmation and the created student in the same canonical operations snapshot", () => {
  const storage = new MemoryStorage();
  const seeded = ensureSchoolDemoStore(storage, {
    school: initialSchoolData,
    operations: initialOperationsData,
  });
  const enrollment = {
    id: 88, name: "Enrolled demo student", stage: "Ensino Fundamental",
    classId: 2, className: "3º ano · Turma A", status: "Matrícula confirmada",
    documents: "4 de 4", documentsRequired: 4, documentsReceived: 4,
    studentId: 99, confirmedAt: "2026-12-02",
  };
  const student = {
    id: 99, name: "Enrolled demo student", classId: 2,
    className: "3º ano · Turma A", enrollmentId: 88, status: "Ativo",
  };
  writeSchoolDemoSection(storage, "operations", {
    enrollments: [...seeded.operations.enrollments, enrollment],
    students: [...seeded.operations.students, student],
  }, { school: initialSchoolData, operations: initialOperationsData });

  const saved = parseSchoolDemoStore(storage.getItem(SCHOOL_DEMO_STORAGE_KEY));
  assert.equal(saved.operations.enrollments.find((item) => item.id === 88).studentId, 99);
  assert.equal(saved.operations.students.find((item) => item.id === 99).enrollmentId, 88);
  assert.equal(saved.operations.classes.length, seeded.operations.classes.length);
  assert.equal(saved.operations.billingPlans.length, seeded.operations.billingPlans.length);
});

test("preserves intentionally empty legacy portal collections instead of reseeding them", () => {
  const storage = new MemoryStorage();
  storage.setItem(LEGACY_PORTAL_STORAGE_KEY, JSON.stringify({
    tasks: [], notices: [], materials: [], events: [],
  }));

  const snapshot = ensureSchoolDemoStore(storage, defaults);

  assert.deepEqual(snapshot.school.tasks, []);
  assert.deepEqual(snapshot.school.notices, []);
  assert.deepEqual(snapshot.school.materials, []);
  assert.deepEqual(snapshot.school.events, []);
});

test("imports both previous stores into one canonical key and removes old keys after verification", () => {
  const storage = new MemoryStorage();
  storage.setItem(LEGACY_PORTAL_STORAGE_KEY, JSON.stringify({
    tasks: [{ id: 8, title: "Shared portal task", subject: "Math", due: "2026-12-12", done: false }],
    notices: [{ id: 9, title: "Shared notice", body: "Visible to families", date: "Today", audience: "All" }],
    materials: [], events: [],
  }));
  storage.setItem(LEGACY_OPERATIONS_STORAGE_KEY, JSON.stringify({
    tasks: [{ id: 8, title: "Duplicate legacy task", className: "3A", due: "2026-12-12", status: "Pendente" }],
    notices: [{ id: 9, title: "Duplicate legacy notice", message: "Legacy body", audience: "All", date: "Today" }],
    students: [{ id: 2, name: "Legacy student", className: "3A", status: "Active" }],
    staff: [], enrollments: [], attendance: [], bills: [], books: [], assets: [], plans: [], messages: [],
  }));

  const snapshot = ensureSchoolDemoStore(storage, defaults);
  assert.equal(snapshot.schemaVersion, 1);
  assert.equal(snapshot.school.tasks[0].title, "Shared portal task");
  assert.equal(snapshot.school.notices[0].body, "Visible to families");
  assert.equal(snapshot.operations.students[0].name, "Legacy student");
  assert.equal("tasks" in snapshot.operations, false);
  assert.equal("notices" in snapshot.operations, false);
  assert.deepEqual(storage.keys(), [SCHOOL_DEMO_STORAGE_KEY]);
});

test("converts the old operational activity and notice shapes when the portal store is absent", () => {
  const storage = new MemoryStorage();
  storage.setItem(LEGACY_OPERATIONS_STORAGE_KEY, JSON.stringify({
    tasks: [{ id: 4, title: "Legacy task", className: "3A", due: "2026-12-10", status: "Concluída" }],
    notices: [{ id: 5, title: "Legacy notice", message: "Legacy content", audience: "All", date: "Today" }],
    students: [], staff: [], enrollments: [], attendance: [], bills: [], books: [], assets: [], plans: [], messages: [],
  }));
  const snapshot = ensureSchoolDemoStore(storage, defaults);
  assert.equal(snapshot.school.tasks[0].title, "Legacy task");
  assert.equal(snapshot.school.tasks[0].done, true);
  assert.equal(snapshot.school.notices[0].body, "Legacy content");
  assert.equal(snapshot.operations.students.length, 0);
});

test("writes one section without overwriting the other section", () => {
  const storage = new MemoryStorage();
  ensureSchoolDemoStore(storage, defaults);
  writeSchoolDemoSection(storage, "operations", {
    ...defaults.operations,
    students: [{ id: 7, name: "Changed", className: "4A", status: "Active" }],
  }, defaults);
  writeSchoolDemoSection(storage, "school", {
    ...defaults.school,
    tasks: [{ id: 8, title: "New shared task", subject: "Science", due: "2026-12-15", done: false }],
  }, defaults);

  const saved = parseSchoolDemoStore(storage.getItem(SCHOOL_DEMO_STORAGE_KEY));
  assert.equal(saved.school.tasks[0].title, "New shared task");
  assert.equal(saved.operations.students[0].name, "Changed");
  assert.deepEqual(storage.keys(), [SCHOOL_DEMO_STORAGE_KEY]);
});

test("uses defaults for missing collections and rejects malformed canonical snapshots", () => {
  const storage = new MemoryStorage();
  storage.setItem(SCHOOL_DEMO_STORAGE_KEY, JSON.stringify({ schemaVersion: 1, school: { tasks: "invalid" }, operations: {} }));
  const snapshot = ensureSchoolDemoStore(storage, defaults);
  assert.equal(snapshot.school.tasks[0].title, "Default task");
  assert.equal(snapshot.school.notices[0].title, "Default notice");
  assert.equal(snapshot.operations.students[0].name, "Default student");
  assert.equal(parseSchoolDemoStore("{bad json"), null);
});

test("fails closed for unknown sections and invalid values", () => {
  const storage = new MemoryStorage();
  ensureSchoolDemoStore(storage, defaults);
  assert.throws(() => writeSchoolDemoSection(storage, "billing", {}, defaults), /Unknown school data section/);
  assert.throws(() => writeSchoolDemoSection(storage, "school", [], defaults), /must be an object/);
});

test("preserves unique operation-created activities and notices without duplicating shared seed records", () => {
  const storage = new MemoryStorage();
  storage.setItem(LEGACY_PORTAL_STORAGE_KEY, JSON.stringify({
    tasks: [{ id: 1, title: "Canonical task", subject: "Math", due: "2026-12-12", done: false, className: "3A" }],
    notices: [{ id: 1, title: "Canonical notice", body: "Portal body", date: "Today", audience: "All" }],
    materials: [], events: [],
  }));
  storage.setItem(LEGACY_OPERATIONS_STORAGE_KEY, JSON.stringify({
    tasks: [
      { id: 1, title: "Duplicate seed task", className: "3A", due: "2026-12-12", status: "Pendente" },
      { id: 900, title: "New operation task", className: "4A", due: "2026-12-20", status: "Pendente" },
    ],
    notices: [
      { id: 1, title: "Duplicate seed notice", message: "Duplicate", audience: "All", date: "Today" },
      { id: 901, title: "New operation notice", message: "Keep this message", audience: "4A", date: "Today" },
    ],
    students: [], staff: [], enrollments: [], attendance: [], bills: [], books: [], assets: [], plans: [], messages: [],
  }));

  const snapshot = ensureSchoolDemoStore(storage, defaults);
  assert.deepEqual(snapshot.school.tasks.map((item) => item.id), [1, 900]);
  assert.deepEqual(snapshot.school.notices.map((item) => item.id), [1, 901]);
  assert.equal(snapshot.school.notices[1].body, "Keep this message");
});

test("does not rewrite an unchanged canonical snapshot or echo a storage event", () => {
  const storage = new MemoryStorage();
  const initial = ensureSchoolDemoStore(storage, defaults);
  const writesAfterInitialization = storage.setItemCalls;

  ensureSchoolDemoStore(storage, defaults);
  writeSchoolDemoSection(storage, "school", initial.school, defaults);

  assert.equal(storage.setItemCalls, writesAfterInitialization);

  writeSchoolDemoSection(storage, "school", {
    ...initial.school,
    tasks: [...initial.school.tasks, {
      id: 99, title: "One real change", subject: "Science",
      due: "2026-12-20", done: false, className: "4A",
    }],
  }, defaults);

  assert.equal(storage.setItemCalls, writesAfterInitialization + 1);
  const saved = parseSchoolDemoStore(storage.getItem(SCHOOL_DEMO_STORAGE_KEY));
  assert.equal(saved.school.tasks.at(-1).title, "One real change");
});

test("private document metadata and audit events share the canonical operations SSOT", async () => {
  const storage = new MemoryStorage();
  const defaults = { school: initialSchoolData, operations: initialOperationsData };
  const eventInput = {
    id: "store_event_1", schoolId: "pincelmagico", actorId: "secretary_1",
    actorRole: "secretary", eventType: "enrollment.created", entityType: "enrollment",
    entityId: "enrollment_88", occurredAt: "2026-12-02T10:00:00.000Z",
    metadata: { status: "Pré-matrícula", count: 1 },
  };
  const first = await appendSchoolAuditEventToStore(storage, eventInput, defaults);
  assert.match(first.hash, /^[a-f0-9]{64}$/);
  const savedFirst = parseSchoolDemoStore(storage.getItem(SCHOOL_DEMO_STORAGE_KEY));
  assert.equal(savedFirst.operations.auditEvents.length, 1);
  assert.deepEqual(savedFirst.operations.documents, []);
  await assert.rejects(appendSchoolAuditEventToStore(storage, {
    ...eventInput, id: "wrong_tenant_event", schoolId: "another-school",
  }, defaults), /another school/);

  const second = await appendSchoolAuditEventToStore(storage, {
    ...eventInput, id: "store_event_2", entityId: "enrollment_89",
    occurredAt: "2026-12-02T10:01:00.000Z",
  }, defaults);
  const savedSecond = parseSchoolDemoStore(storage.getItem(SCHOOL_DEMO_STORAGE_KEY));
  assert.equal(savedSecond.operations.auditEvents.length, 2);
  assert.equal(second.previousHash, first.hash);
  assert.throws(() => writeSchoolDemoSection(storage, "operations", { auditEvents: [] }, defaults), /append-only/);
  assert.throws(() => writeSchoolDemoSection(storage, "operations", {
    auditEvents: [{ ...first, metadata: { status: "rewritten" } }, second],
  }, defaults), /append-only/);

  const document = {
    id: "doc_1", schoolId: "pincelmagico", studentId: 11, enrollmentId: 88,
    documentType: "identity_document", storageObjectKey: "schools/pincelmagico/students/11/documents/doc_1/id.pdf",
    status: "pending_upload", private: true,
  };
  writeSchoolDemoSection(storage, "operations", { documents: [document] }, defaults);
  const savedDocument = parseSchoolDemoStore(storage.getItem(SCHOOL_DEMO_STORAGE_KEY));
  assert.deepEqual(savedDocument.operations.documents, [document]);
  assert.equal(savedDocument.operations.auditEvents.length, 2);
});
