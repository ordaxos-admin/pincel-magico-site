import test from "node:test";
import assert from "node:assert/strict";
import {
  getSchoolLessonJournalForClass,
  normalizeSchoolLessonJournal,
  saveSchoolLessonJournalEntry,
} from "../src/lib/school-lesson-journal.mjs";
import { initialOperationsData, initialSchoolData } from "../src/lib/school-demo-defaults.mjs";
import {
  SCHOOL_DEMO_STORAGE_KEY,
  ensureSchoolDemoStore,
  parseSchoolDemoStore,
  writeSchoolDemoSection,
} from "../src/lib/school-demo-store.mjs";

class MemoryStorage {
  values = new Map();
  getItem(key) { return this.values.has(key) ? this.values.get(key) : null; }
  setItem(key, value) { this.values.set(key, String(value)); }
  removeItem(key) { this.values.delete(key); }
}

const actor = { role: "teacher", staffId: 1, name: "Marina Costa", assignedClassIds: [2, 3, 4] };
const baseEntry = {
  id: 10,
  classId: 2,
  className: "3º ano · Turma A",
  subjectId: 1,
  subject: "Língua Portuguesa",
  teacherId: 1,
  teacher: "Marina Costa",
  lessonDate: "2026-12-04",
  content: "Leitura e interpretação de texto.",
  activities: "Leitura compartilhada e conversa orientada.",
  homework: "Registrar três ideias principais.",
  notes: "A turma participou da discussão.",
  createdAt: "2026-12-04T11:00:00.000Z",
  updatedAt: "2026-12-04T11:00:00.000Z",
};

test("teacher saves a lesson record only for an assigned class", () => {
  const saved = saveSchoolLessonJournalEntry([], baseEntry, actor);

  assert.equal(saved.length, 1);
  assert.deepEqual(saved[0], { ...baseEntry, revision: 1, revisionHistory: [] });
});

test("rejects unassigned classes, another teacher identity and non-teacher writers", () => {
  assert.throws(() => saveSchoolLessonJournalEntry([], {
    ...baseEntry, classId: 1, className: "2º ano · Turma B",
  }, actor), /not assigned/);
  assert.throws(() => saveSchoolLessonJournalEntry([], {
    ...baseEntry, teacherId: 2, teacher: "Rafael Santos",
  }, actor), /valid class, subject, teacher/);
  assert.throws(() => saveSchoolLessonJournalEntry([], baseEntry, {
    ...actor, role: "student",
  }), /not assigned/);
});

test("rejects impossible dates, blank lesson content and invalid timestamps", () => {
  assert.throws(() => saveSchoolLessonJournalEntry([], {
    ...baseEntry, lessonDate: "2026-02-30",
  }, actor), /valid class, subject, teacher and lesson date/);
  assert.throws(() => saveSchoolLessonJournalEntry([], {
    ...baseEntry, content: "   ",
  }, actor), /Lesson content is required/);
  assert.throws(() => saveSchoolLessonJournalEntry([], {
    ...baseEntry, updatedAt: "ontem",
  }, actor), /valid update timestamp/);
});

test("updates one existing lesson without duplicating it or changing its original identity", () => {
  const saved = saveSchoolLessonJournalEntry([], baseEntry, actor);
  const updated = saveSchoolLessonJournalEntry(saved, {
    ...baseEntry,
    content: "Versão revisada do conteúdo ministrado.",
    updatedAt: "2026-12-04T13:00:00.000Z",
  }, actor);

  assert.equal(updated.length, 1);
  assert.equal(updated[0].id, 10);
  assert.equal(updated[0].createdAt, baseEntry.createdAt);
  assert.equal(updated[0].updatedAt, "2026-12-04T13:00:00.000Z");
  assert.equal(updated[0].content, "Versão revisada do conteúdo ministrado.");
  assert.equal(updated[0].revision, 2);
  assert.deepEqual(updated[0].revisionHistory, [{
    revision: 1,
    teacherId: 1,
    teacher: "Marina Costa",
    updatedAt: baseEntry.updatedAt,
    content: baseEntry.content,
    activities: baseEntry.activities,
    homework: baseEntry.homework,
    notes: baseEntry.notes,
  }]);
  assert.equal(saved[0].content, baseEntry.content);
});

test("lesson journal retains only the latest ten prior versions without mutating earlier snapshots", () => {
  let entries = saveSchoolLessonJournalEntry([], baseEntry, actor);
  for (let index = 1; index <= 12; index += 1) {
    entries = saveSchoolLessonJournalEntry(entries, {
      ...baseEntry,
      content: "Versão " + index,
      updatedAt: "2026-12-04T" + String(11 + index).padStart(2, "0") + ":00:00.000Z",
    }, actor);
  }

  assert.equal(entries[0].revision, 13);
  assert.equal(entries[0].revisionHistory.length, 10);
  assert.equal(entries[0].revisionHistory[0].revision, 3);
  assert.equal(entries[0].revisionHistory.at(-1).revision, 12);
  assert.equal(entries[0].revisionHistory.at(-1).content, "Versão 11");
});

test("lesson class, subject, date and ownership cannot be reassigned during correction", () => {
  const saved = saveSchoolLessonJournalEntry([], baseEntry, actor);
  assert.throws(() => saveSchoolLessonJournalEntry(saved, {
    ...baseEntry, classId: 3, className: "4º ano · Turma A",
  }, actor), /cannot be changed/);
  assert.throws(() => saveSchoolLessonJournalEntry(saved, {
    ...baseEntry, lessonDate: "2026-12-05",
  }, actor), /cannot be changed/);
  assert.throws(() => saveSchoolLessonJournalEntry(saved, baseEntry, {
    ...actor, staffId: 2, name: "Rafael Santos", assignedClassIds: [3],
  }), /not assigned/);
});

test("normalizes and sorts lesson history by date while isolating class and month", () => {
  const entries = [
    baseEntry,
    { ...baseEntry, id: 11, lessonDate: "2026-12-02", content: "Conteúdo anterior." },
    { ...baseEntry, id: 12, classId: 3, className: "4º ano · Turma A", lessonDate: "2026-12-03" },
    { ...baseEntry, id: 13, lessonDate: "2026-11-30" },
    { ...baseEntry, id: 14, lessonDate: "2026-12-01", content: " " },
  ];
  assert.deepEqual(getSchoolLessonJournalForClass(entries, 2, { month: "2026-12" }).map((item) => item.id), [10, 11]);
  assert.deepEqual(getSchoolLessonJournalForClass(entries, 3, { month: "2026-12" }).map((item) => item.id), [12]);
  assert.deepEqual(getSchoolLessonJournalForClass(entries, 2, { month: "2026-13" }), []);
  assert.deepEqual(normalizeSchoolLessonJournal(null), []);
});

test("stores the lesson journal in the same canonical operations snapshot without changing other domains", () => {
  const storage = new MemoryStorage();
  const defaults = { school: initialSchoolData, operations: initialOperationsData };
  const seeded = ensureSchoolDemoStore(storage, defaults);
  assert.deepEqual(seeded.operations.lessonJournal, initialOperationsData.lessonJournal);

  const lessons = saveSchoolLessonJournalEntry(seeded.operations.lessonJournal, baseEntry, actor);
  writeSchoolDemoSection(storage, "operations", { lessonJournal: lessons }, defaults);
  const saved = parseSchoolDemoStore(storage.getItem(SCHOOL_DEMO_STORAGE_KEY));

  assert.deepEqual(saved.operations.lessonJournal, lessons);
  assert.equal(saved.operations.attendance.length, seeded.operations.attendance.length);
  assert.equal(saved.operations.grades.length, seeded.operations.grades.length);
  assert.equal(saved.operations.bills.length, seeded.operations.bills.length);
  assert.equal(saved.school.tasks.length, seeded.school.tasks.length);
});
