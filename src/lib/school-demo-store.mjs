import { appendSchoolAuditEvent } from "./school-audit-log.mjs";

export const SCHOOL_DEMO_STORAGE_KEY = "pincelmagico-school-demo-v1";
export const LEGACY_PORTAL_STORAGE_KEY = "pincelmagico-portal-demo-v1";
export const LEGACY_OPERATIONS_STORAGE_KEY = "pincelmagico-operacao-escolar-demo-v1";
const SCHEMA_VERSION = 1;

const OPERATION_COLLECTIONS = ["students", "classes", "staff", "enrollments", "attendance", "taskSubmissions", "lessonJournal", "bills", "billingPlans", "payments", "academicTerms", "subjects", "assessments", "grades", "books", "assets", "plans", "messages", "documents", "demoDocumentChecklist", "auditEvents", "collectionActions", "admissionLeads", "schoolEvents"];
const SCHOOL_COLLECTIONS = ["tasks", "notices", "materials", "events"];

function isRecord(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}
function parseRecord(raw) {
  if (typeof raw !== "string" || !raw) return null;
  try { const value = JSON.parse(raw); return isRecord(value) ? value : null; } catch { return null; }
}
function normalizedCollections(defaults, source, keys) {
  const result = { ...(isRecord(defaults) ? defaults : {}) };
  for (const key of keys) {
    if (Array.isArray(source?.[key])) result[key] = source[key];
    if (!Array.isArray(result[key])) result[key] = [];
  }
  return result;
}
function convertLegacyTasks(tasks) {
  if (!Array.isArray(tasks)) return undefined;
  return tasks.filter((item) => isRecord(item) && Number.isFinite(item.id) && typeof item.title === "string")
    .map((item) => ({
      id: item.id, title: item.title,
      subject: typeof item.subject === "string" ? item.subject : "",
      due: typeof item.due === "string" ? item.due : "",
      done: item.done === true || item.status === "Concluída",
      className: typeof item.className === "string" ? item.className : "3º ano · Turma A",
    }));
}
function convertLegacyNotices(notices) {
  if (!Array.isArray(notices)) return undefined;
  return notices.filter((item) => isRecord(item) && Number.isFinite(item.id) && typeof item.title === "string")
    .map((item) => ({
      id: item.id, title: item.title,
      body: typeof item.body === "string" ? item.body : typeof item.message === "string" ? item.message : "",
      date: typeof item.date === "string" ? item.date : "",
      audience: typeof item.audience === "string" ? item.audience : "Todas as turmas",
    }));
}
function appendOnlyPrefixMatches(current, next) {
  if (!Array.isArray(current) || !Array.isArray(next) || next.length < current.length) return false;
  for (let index = 0; index < current.length; index += 1) {
    if (JSON.stringify(current[index]) !== JSON.stringify(next[index])) return false;
  }
  return true;
}
function mergeById(primary, imported) {
  const result = Array.isArray(primary) ? [...primary] : [];
  const seen = new Set(result.filter(isRecord).map((item) => item.id));
  for (const item of Array.isArray(imported) ? imported : []) {
    if (!isRecord(item) || seen.has(item.id)) continue;
    result.push(item);
    seen.add(item.id);
  }
  return result;
}
function migrateLegacy(rawPortal, rawOperations) {
  const portal = parseRecord(rawPortal);
  const legacyOperations = parseRecord(rawOperations);
  const school = {};
  const convertedTasks = convertLegacyTasks(legacyOperations?.tasks);
  const convertedNotices = convertLegacyNotices(legacyOperations?.notices);
  const portalTasks = Array.isArray(portal?.tasks) ? portal.tasks : undefined;
  const portalNotices = Array.isArray(portal?.notices) ? portal.notices : undefined;
  if (portalTasks !== undefined || convertedTasks !== undefined) {
    school.tasks = mergeById(portalTasks, convertedTasks);
  }
  if (portalNotices !== undefined || convertedNotices !== undefined) {
    school.notices = mergeById(portalNotices, convertedNotices);
  }
  for (const key of ["materials", "events"]) {
    if (Array.isArray(portal?.[key])) school[key] = portal[key];
  }

  const operations = {};
  for (const key of OPERATION_COLLECTIONS) {
    if (Array.isArray(legacyOperations?.[key])) operations[key] = legacyOperations[key];
  }
  return { school, operations };
}
function isCanonicalStore(value) {
  return isRecord(value) && value.schemaVersion === SCHEMA_VERSION && isRecord(value.school) && isRecord(value.operations);
}

/** Creates or reads the single canonical store; old keys are removed after verified migration. */
export function ensureSchoolDemoStore(storage, defaults = {}) {
  if (!storage || typeof storage.getItem !== "function" || typeof storage.setItem !== "function") {
    throw new TypeError("A storage adapter is required.");
  }
  const current = parseRecord(storage.getItem(SCHOOL_DEMO_STORAGE_KEY));
  let base;
  let migrated = false;
  if (isCanonicalStore(current)) base = current;
  else {
    base = { schemaVersion: SCHEMA_VERSION, ...migrateLegacy(
      storage.getItem(LEGACY_PORTAL_STORAGE_KEY),
      storage.getItem(LEGACY_OPERATIONS_STORAGE_KEY),
    ) };
    migrated = true;
  }

  const snapshot = {
    schemaVersion: SCHEMA_VERSION,
    school: normalizedCollections(defaults.school, base.school, SCHOOL_COLLECTIONS),
    operations: normalizedCollections(defaults.operations, base.operations, OPERATION_COLLECTIONS),
  };
  const serialized = JSON.stringify(snapshot);
  if (storage.getItem(SCHOOL_DEMO_STORAGE_KEY) !== serialized) {
    storage.setItem(SCHOOL_DEMO_STORAGE_KEY, serialized);
  }
  const verified = parseRecord(storage.getItem(SCHOOL_DEMO_STORAGE_KEY));
  if (!isCanonicalStore(verified) || JSON.stringify(verified) !== serialized) {
    throw new Error("Canonical school snapshot verification failed.");
  }

  if (migrated || storage.getItem(LEGACY_PORTAL_STORAGE_KEY) !== null ||
      storage.getItem(LEGACY_OPERATIONS_STORAGE_KEY) !== null) {
    try {
      storage.removeItem?.(LEGACY_PORTAL_STORAGE_KEY);
      storage.removeItem?.(LEGACY_OPERATIONS_STORAGE_KEY);
    } catch { /* The canonical snapshot has already been verified. */ }
  }
  return verified;
}
export function parseSchoolDemoStore(raw) {
  const value = parseRecord(raw);
  return isCanonicalStore(value) ? value : null;
}
export function writeSchoolDemoSection(storage, section, value, defaults = {}) {
  if (section !== "school" && section !== "operations") throw new TypeError("Unknown school data section.");
  if (!isRecord(value)) throw new TypeError("A school data section must be an object.");
  const current = ensureSchoolDemoStore(storage, defaults);
  if (section === "operations" && Object.hasOwn(value, "auditEvents") &&
      !appendOnlyPrefixMatches(current.operations.auditEvents, value.auditEvents)) {
    throw new Error("School audit events are append-only in the canonical demo store.");
  }
  const next = { ...current, [section]: { ...current[section], ...value } };
  const serialized = JSON.stringify(next);
  if (storage.getItem(SCHOOL_DEMO_STORAGE_KEY) !== serialized) {
    storage.setItem(SCHOOL_DEMO_STORAGE_KEY, serialized);
  }
  const verified = parseRecord(storage.getItem(SCHOOL_DEMO_STORAGE_KEY));
  if (!isCanonicalStore(verified) || JSON.stringify(verified) !== serialized) {
    throw new Error("Canonical school snapshot verification failed after write.");
  }
  return verified;
}


/** Appends one hash-chained event to the canonical operations snapshot. */
export async function appendSchoolAuditEventToStore(storage, input, defaults = {}) {
  const current = ensureSchoolDemoStore(storage, defaults);
  const expectedSchoolId = current.school.schoolSlug || current.operations.schoolSlug || input?.schoolId;
  const auditEvents = await appendSchoolAuditEvent(
    current.operations.auditEvents,
    input,
    { expectedSchoolId },
  );
  const saved = writeSchoolDemoSection(storage, "operations", { auditEvents }, defaults);
  return saved.operations.auditEvents[saved.operations.auditEvents.length - 1];
}
