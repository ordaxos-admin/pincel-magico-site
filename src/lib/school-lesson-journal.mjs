const DATE_PATTERN = /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/;

function isRecord(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function isSchoolDate(value) {
  if (typeof value !== "string" || !DATE_PATTERN.test(value)) return false;
  const date = new Date(value + "T00:00:00.000Z");
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function isTimestamp(value) {
  return typeof value === "string" && Number.isFinite(Date.parse(value));
}

function normalizeLessonRevisionHistory(value) {
  if (!Array.isArray(value)) return [];
  return value.filter((item) =>
    isRecord(item) &&
    Number.isSafeInteger(item.revision) && item.revision > 0 &&
    Number.isSafeInteger(item.teacherId) && item.teacherId > 0 &&
    typeof item.teacher === "string" && item.teacher.trim() &&
    isTimestamp(item.updatedAt) &&
    typeof item.content === "string" && item.content.trim() &&
    typeof item.activities === "string" &&
    typeof item.homework === "string" &&
    typeof item.notes === "string"
  ).map((item) => ({
    revision: item.revision,
    teacherId: item.teacherId,
    teacher: item.teacher.trim(),
    updatedAt: item.updatedAt,
    content: item.content.trim(),
    activities: item.activities.trim(),
    homework: item.homework.trim(),
    notes: item.notes.trim(),
  })).slice(-10);
}

function cleanText(value, field, maxLength, required = false) {
  if (typeof value !== "string") throw new TypeError(field + " must be text.");
  const text = value.trim();
  if (required && !text) throw new TypeError(field + " is required.");
  if (text.length > maxLength) throw new RangeError(field + " is too long.");
  return text;
}

export function normalizeSchoolLessonJournal(value) {
  if (!Array.isArray(value)) return [];
  return value.filter((item) =>
    isRecord(item) &&
    Number.isSafeInteger(item.id) && item.id > 0 &&
    Number.isSafeInteger(item.classId) && item.classId > 0 &&
    Number.isSafeInteger(item.subjectId) && item.subjectId > 0 &&
    Number.isSafeInteger(item.teacherId) && item.teacherId > 0 &&
    typeof item.className === "string" && item.className.trim() &&
    typeof item.subject === "string" && item.subject.trim() &&
    typeof item.teacher === "string" && item.teacher.trim() &&
    isSchoolDate(item.lessonDate) &&
    typeof item.content === "string" && item.content.trim() &&
    typeof item.activities === "string" &&
    typeof item.homework === "string" &&
    typeof item.notes === "string" &&
    isTimestamp(item.createdAt) &&
    isTimestamp(item.updatedAt)
  ).map((item) => {
    const revisionHistory = normalizeLessonRevisionHistory(item.revisionHistory);
    return {
      id: item.id,
      classId: item.classId,
      className: item.className.trim(),
      subjectId: item.subjectId,
      subject: item.subject.trim(),
      teacherId: item.teacherId,
      teacher: item.teacher.trim(),
      lessonDate: item.lessonDate,
      content: item.content.trim(),
      activities: item.activities.trim(),
      homework: item.homework.trim(),
      notes: item.notes.trim(),
      createdAt: item.createdAt,
      updatedAt: item.updatedAt,
      revision: Number.isSafeInteger(item.revision) && item.revision > 0
        ? item.revision
        : revisionHistory.length + 1,
      revisionHistory,
    };
  });
}

/**
 * Creates or updates one local demonstration lesson. A teacher may only write
 * for an assigned class and may only edit their own lesson. Class, subject,
 * date and teacher identity are immutable after the first save.
 */
export function saveSchoolLessonJournalEntry(entries, input, actor) {
  if (!Array.isArray(entries) || !isRecord(input) || !isRecord(actor)) {
    throw new TypeError("Lesson journal data and actor are required.");
  }
  if (actor.role !== "teacher" || !Number.isSafeInteger(actor.staffId) || actor.staffId < 1 ||
      typeof actor.name !== "string" || !actor.name.trim() ||
      !Array.isArray(actor.assignedClassIds) ||
      !actor.assignedClassIds.includes(input.classId)) {
    throw new Error("This teacher is not assigned to the selected class.");
  }

  if (!Number.isSafeInteger(input.id) || input.id < 1 ||
      !Number.isSafeInteger(input.classId) || input.classId < 1 ||
      !Number.isSafeInteger(input.subjectId) || input.subjectId < 1 ||
      !Number.isSafeInteger(input.teacherId) || input.teacherId !== actor.staffId ||
      typeof input.teacher !== "string" || input.teacher.trim() !== actor.name.trim() ||
      typeof input.className !== "string" || !input.className.trim() ||
      typeof input.subject !== "string" || !input.subject.trim() ||
      !isSchoolDate(input.lessonDate)) {
    throw new TypeError("A valid class, subject, teacher and lesson date are required.");
  }

  const next = {
    id: input.id,
    classId: input.classId,
    className: cleanText(input.className, "Class", 160, true),
    subjectId: input.subjectId,
    subject: cleanText(input.subject, "Subject", 120, true),
    teacherId: input.teacherId,
    teacher: cleanText(input.teacher, "Teacher", 120, true),
    lessonDate: input.lessonDate,
    content: cleanText(input.content, "Lesson content", 3000, true),
    activities: cleanText(input.activities ?? "", "Activities", 3000),
    homework: cleanText(input.homework ?? "", "Homework", 1500),
    notes: cleanText(input.notes ?? "", "Notes", 3000),
    updatedAt: input.updatedAt,
  };
  if (!isTimestamp(next.updatedAt)) throw new TypeError("A valid update timestamp is required.");

  const matches = entries.filter((item) => item?.id === input.id);
  if (matches.length > 1) throw new Error("Duplicate lesson identifiers must be resolved before editing.");
  const existing = matches[0];
  if (existing) {
    if (existing.teacherId !== actor.staffId ||
        existing.classId !== next.classId ||
        existing.subjectId !== next.subjectId ||
        existing.lessonDate !== next.lessonDate) {
      throw new Error("Lesson ownership and class, subject and date cannot be changed.");
    }
    const revisionHistory = normalizeLessonRevisionHistory(existing.revisionHistory);
    const currentRevision = Number.isSafeInteger(existing.revision) && existing.revision > 0
      ? existing.revision
      : revisionHistory.length + 1;
    const previousVersion = {
      revision: currentRevision,
      teacherId: existing.teacherId,
      teacher: existing.teacher,
      updatedAt: existing.updatedAt,
      content: existing.content,
      activities: existing.activities,
      homework: existing.homework,
      notes: existing.notes,
    };
    return entries.map((item) => item === existing
      ? {
          ...next,
          createdAt: existing.createdAt,
          revision: currentRevision + 1,
          revisionHistory: [...revisionHistory, previousVersion].slice(-10),
        }
      : item
    );
  }

  if (entries.some((item) => item?.id === input.id)) {
    throw new Error("Lesson identifier already exists.");
  }
  if (!isTimestamp(input.createdAt)) throw new TypeError("A valid creation timestamp is required.");
  return [...entries, { ...next, createdAt: input.createdAt, revision: 1, revisionHistory: [] }];
}

export function getSchoolLessonJournalForClass(entries, classId, { month } = {}) {
  if (!Array.isArray(entries) || !Number.isSafeInteger(classId) || classId < 1) return [];
  if (month !== undefined && (typeof month !== "string" || !(/^[0-9]{4}-(0[1-9]|1[0-2])$/).test(month))) return [];
  return normalizeSchoolLessonJournal(entries)
    .filter((item) => item.classId === classId && (month === undefined || item.lessonDate.slice(0, 7) === month))
    .sort((a, b) => b.lessonDate.localeCompare(a.lessonDate) || b.updatedAt.localeCompare(a.updatedAt) || b.id - a.id);
}
