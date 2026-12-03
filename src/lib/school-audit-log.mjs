import { SCHOOL_ROLES } from "./school-domain.ts";

const EVENT_ENTITY_TYPES = Object.freeze({
  "enrollment.created": ["enrollment"],
  "enrollment.document_received": ["enrollment", "document"],
  "enrollment.confirmed": ["enrollment", "student"],
  "student.class_assigned": ["student"],
  "class.created": ["class"],
  "attendance.recorded": ["attendance"],
  "grade.recorded": ["grade"],
  "grade.updated": ["grade"],
  "assessment.created": ["assessment"],
  "report_card.published": ["report_card"],
  "tuition.charge_generated": ["tuition_charge"],
  "tuition.payment_registered": ["payment"],
  "document.registered": ["document"],
  "document.reviewed": ["document"],
  "document.archived": ["document"],
  "membership.invited": ["membership"],
  "membership.role_changed": ["membership"],
  "membership.revoked": ["membership"],
  "communication.published": ["communication"],
  "communication.sent": ["communication"],
  "library.loan_created": ["loan"],
  "asset.updated": ["asset"],
  "maintenance.created": ["maintenance"],
});
export const SCHOOL_AUDIT_EVENT_TYPES = Object.freeze(Object.keys(EVENT_ENTITY_TYPES));
export const SCHOOL_AUDIT_ENTITY_TYPES = Object.freeze([...new Set(Object.values(EVENT_ENTITY_TYPES).flat())]);

const INPUT_KEYS = new Set(["id", "schoolId", "actorId", "actorRole", "eventType", "entityType", "entityId", "occurredAt", "metadata"]);
const EVENT_KEYS = new Set([...INPUT_KEYS, "previousHash", "hash"]);
const METADATA_KEYS = new Set([
  "studentId", "classId", "enrollmentId", "documentId", "assessmentId", "gradeId",
  "paymentId", "chargeId", "amount", "currency", "competence", "dueDate", "periodId",
  "documentType", "status", "reasonCode", "count", "changedField", "recipientCount",
]);

function isRecord(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}
function stableStringify(value) {
  if (Array.isArray(value)) return "[" + value.map(stableStringify).join(",") + "]";
  if (isRecord(value)) {
    return "{" + Object.keys(value).sort().map((key) => JSON.stringify(key) + ":" + stableStringify(value[key])).join(",") + "}";
  }
  return JSON.stringify(value);
}
async function sha256(value) {
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) throw new Error("Web Crypto SHA-256 is required for school audit events.");
  const bytes = new TextEncoder().encode(value);
  const digest = await subtle.digest("SHA-256", bytes);
  return [...new Uint8Array(digest)].map((item) => item.toString(16).padStart(2, "0")).join("");
}
function validateMetadata(metadata) {
  if (!isRecord(metadata)) throw new TypeError("Audit metadata must be a plain object.");
  const result = {};
  for (const [key, value] of Object.entries(metadata)) {
    if (!METADATA_KEYS.has(key)) throw new TypeError("Audit metadata key is not allowlisted: " + key);
    if (typeof value === "string" && value.length > 256) throw new TypeError("Audit metadata strings must be at most 256 characters.");
    if (typeof value === "number" && !Number.isFinite(value)) throw new TypeError("Audit metadata numbers must be finite.");
    if (value !== null && !["string", "number", "boolean"].includes(typeof value)) {
      throw new TypeError("Audit metadata values must be scalar.");
    }
    result[key] = value;
  }
  return result;
}
function validateAuditInput(input, expectedSchoolId, allowChainFields = false) {
  if (!isRecord(input)) throw new TypeError("Audit event input must be an object.");
  const allowedKeys = allowChainFields ? EVENT_KEYS : INPUT_KEYS;
  if (Object.keys(input).some((key) => !allowedKeys.has(key))) throw new TypeError("Audit event contains unsupported fields.");
  if (typeof input.id !== "string" || !/^[A-Za-z0-9_-]{1,128}$/.test(input.id)) throw new TypeError("Audit event id is invalid.");
  if (typeof input.schoolId !== "string" || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(input.schoolId)) throw new TypeError("Audit school id is invalid.");
  if (expectedSchoolId && input.schoolId !== expectedSchoolId) throw new Error("Audit event belongs to another school.");
  if (typeof input.actorId !== "string" || !/^[A-Za-z0-9_-]{1,128}$/.test(input.actorId)) throw new TypeError("Audit actor id is invalid.");
  if (!SCHOOL_ROLES.includes(input.actorRole)) throw new TypeError("Audit actor role is invalid.");
  const allowedEntities = EVENT_ENTITY_TYPES[input.eventType];
  if (!allowedEntities || !allowedEntities.includes(input.entityType)) throw new TypeError("Audit event type and entity type are incompatible.");
  if (typeof input.entityId !== "string" && typeof input.entityId !== "number") throw new TypeError("Audit entity id is invalid.");
  const entityId = String(input.entityId);
  if (!/^[A-Za-z0-9._:-]{1,128}$/.test(entityId)) throw new TypeError("Audit entity id is invalid.");
  const occurredAt = new Date(input.occurredAt);
  if (typeof input.occurredAt !== "string" || !Number.isFinite(occurredAt.getTime())) throw new TypeError("Audit timestamp is invalid.");
  const metadata = validateMetadata(input.metadata ?? {});
  return {
    id: input.id,
    schoolId: input.schoolId,
    actorId: input.actorId,
    actorRole: input.actorRole,
    eventType: input.eventType,
    entityType: input.entityType,
    entityId,
    occurredAt: occurredAt.toISOString(),
    metadata,
  };
}

export async function verifySchoolAuditChain(events) {
  if (!Array.isArray(events)) return { valid: false, index: -1, reason: "events_not_array" };
  const ids = new Set();
  let previousHash = null;
  for (let index = 0; index < events.length; index += 1) {
    const event = events[index];
    if (!isRecord(event) || Object.keys(event).some((key) => !EVENT_KEYS.has(key))) {
      return { valid: false, index, reason: "event_shape_invalid" };
    }
    if (ids.has(event.id)) return { valid: false, index, reason: "duplicate_event_id" };
    ids.add(event.id);
    if (event.previousHash !== previousHash) return { valid: false, index, reason: "previous_hash_mismatch" };
    if (typeof event.hash !== "string" || !/^[a-f0-9]{64}$/.test(event.hash)) {
      return { valid: false, index, reason: "event_hash_invalid" };
    }
    let payload;
    try {
      payload = validateAuditInput(event, undefined, true);
    } catch {
      return { valid: false, index, reason: "event_payload_invalid" };
    }
    payload.previousHash = event.previousHash;
    const expected = await sha256(stableStringify(payload));
    if (expected !== event.hash) return { valid: false, index, reason: "event_hash_mismatch" };
    previousHash = event.hash;
  }
  return { valid: true, length: events.length, lastHash: previousHash };
}

export async function appendSchoolAuditEvent(events, input, options = {}) {
  if (!Array.isArray(events)) throw new TypeError("Audit events must be an array.");
  if (isRecord(input) && (Object.hasOwn(input, "hash") || Object.hasOwn(input, "previousHash"))) throw new TypeError("Audit chain fields are generated by the domain.");
  const verification = await verifySchoolAuditChain(events);
  if (!verification.valid) throw new Error("Audit chain is invalid; append denied at index " + verification.index + ".");
  if (events.some((event) => event.id === input?.id)) throw new Error("Audit event id already exists.");
  const payload = validateAuditInput(input, options.expectedSchoolId);
  payload.previousHash = verification.lastHash;
  const event = Object.freeze({ ...payload, metadata: Object.freeze({ ...payload.metadata }), hash: await sha256(stableStringify(payload)) });
  return [...events, event];
}

function hasId(values, id) {
  return Array.isArray(values) && values.some((value) => String(value) === String(id));
}
export function canReadSchoolAuditEvent(actor, event) {
  if (!isRecord(actor) || !isRecord(event) || actor.status !== "active" ||
      actor.schoolSlug !== event.schoolId || !SCHOOL_ROLES.includes(actor.role)) return false;
  if (actor.role === "school_admin") return true;
  if (actor.role === "secretary") return ["enrollment", "student", "document"].includes(event.entityType);
  if (actor.role === "finance") return ["tuition_charge", "payment"].includes(event.entityType);
  if (actor.role === "coordinator" || actor.role === "teacher") {
    const classId = event.metadata?.classId;
    return ["class", "attendance", "grade", "assessment"].includes(event.entityType) &&
      classId !== undefined && hasId(actor.assignedClassIds, classId);
  }
  if (actor.role === "student") {
    const studentId = event.metadata?.studentId ?? event.entityId;
    return ["student", "attendance", "grade", "assessment", "report_card", "document"].includes(event.entityType) &&
      hasId(actor.studentProfileIds, studentId);
  }
  if (actor.role === "guardian") {
    const studentId = event.metadata?.studentId ?? event.entityId;
    return ["student", "attendance", "grade", "assessment", "report_card", "document"].includes(event.entityType) &&
      hasId(actor.linkedStudentIds, studentId);
  }
  return false;
}

export function filterSchoolAuditEvents(events, actor, filters = {}) {
  if (!Array.isArray(events)) return [];
  let from = null, to = null;
  if (filters.from) {
    const date = new Date(filters.from);
    if (!Number.isFinite(date.getTime())) return [];
    from = date.toISOString();
  }
  if (filters.to) {
    const date = new Date(filters.to);
    if (!Number.isFinite(date.getTime())) return [];
    to = date.toISOString();
  }
  return events.filter((event) => {
    if (!canReadSchoolAuditEvent(actor, event)) return false;
    if (filters.eventType && event.eventType !== filters.eventType) return false;
    if (filters.entityType && event.entityType !== filters.entityType) return false;
    if (filters.actorId && event.actorId !== filters.actorId) return false;
    if (filters.studentId && String(event.metadata?.studentId ?? event.entityId) !== String(filters.studentId)) return false;
    if (filters.classId && String(event.metadata?.classId ?? "") !== String(filters.classId)) return false;
    if (from && event.occurredAt < from) return false;
    if (to && event.occurredAt > to) return false;
    return true;
  });
}
