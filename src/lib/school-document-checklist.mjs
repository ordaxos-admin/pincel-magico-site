import { SCHOOL_ROLES } from "./school-domain.ts";

export const SCHOOL_DEMO_DOCUMENT_TYPES = Object.freeze([
  "birth_certificate",
  "identity_document",
  "proof_of_address",
  "health_record",
]);
export const SCHOOL_DEMO_DOCUMENT_STATUSES = Object.freeze([
  "pending",
  "received",
  "verified",
  "correction_requested",
]);
const REVIEW_REASONS = new Set(["illegible", "wrong_document", "expired", "incomplete", "other"]);
const FORBIDDEN_FILE_FIELDS = new Set([
  "file", "fileBytes", "content", "base64", "dataUrl", "publicUrl", "url",
  "storageObjectKey", "storageReceiptId", "sha256", "mimeType", "sizeBytes",
]);

function isRecord(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}
function assertActor(actor, schoolId, roles) {
  if (!isRecord(actor) || actor.status !== "active" || actor.schoolSlug !== schoolId ||
      !SCHOOL_ROLES.includes(actor.role) || !roles.includes(actor.role) ||
      typeof actor.userId !== "string" || !/^[A-Za-z0-9_-]{1,96}$/.test(actor.userId)) {
    throw new Error("Actor is not authorized for this school document checklist.");
  }
}
function isoDate(value, label) {
  const date = new Date(value);
  if (typeof value !== "string" || !Number.isFinite(date.getTime())) {
    throw new TypeError(label + " is invalid.");
  }
  return date.toISOString();
}
function validateDocument(document) {
  if (!isRecord(document)) throw new TypeError("Demo document must be an object.");
  if (Object.keys(document).some((key) => FORBIDDEN_FILE_FIELDS.has(key))) {
    throw new TypeError("Demo checklist stores metadata only; file content and storage receipts are not supported.");
  }
  if (typeof document.id !== "string" || !/^[A-Za-z0-9_-]{1,96}$/.test(document.id)) {
    throw new TypeError("Demo document id is invalid.");
  }
  if (typeof document.schoolId !== "string" || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(document.schoolId)) {
    throw new TypeError("Demo document school id is invalid.");
  }
  if (!Number.isSafeInteger(document.studentId) || document.studentId < 1) {
    throw new TypeError("Demo document student id is invalid.");
  }
  if (!SCHOOL_DEMO_DOCUMENT_TYPES.includes(document.documentType)) {
    throw new TypeError("Demo document type is invalid.");
  }
  if (!SCHOOL_DEMO_DOCUMENT_STATUSES.includes(document.status)) {
    throw new TypeError("Demo document status is invalid.");
  }
  isoDate(document.createdAt, "Document creation date");
  if (document.status === "pending") {
    if (document.deliveredAt !== null || document.reviewedAt !== null ||
        document.reviewedBy !== null || document.reasonCode !== null) {
      throw new Error("Pending demo document contains delivery or review metadata.");
    }
  } else {
    isoDate(document.deliveredAt, "Document delivery date");
    if (document.status === "received") {
      if (document.reviewedAt !== null || document.reviewedBy !== null || document.reasonCode !== null) {
        throw new Error("Received demo document cannot contain review metadata.");
      }
    } else {
      isoDate(document.reviewedAt, "Document review date");
      if (typeof document.reviewedBy !== "string" || !/^[A-Za-z0-9_-]{1,96}$/.test(document.reviewedBy)) {
        throw new TypeError("Document reviewer id is invalid.");
      }
      if (document.status === "correction_requested" && !REVIEW_REASONS.has(document.reasonCode)) {
        throw new TypeError("A correction request requires an allowlisted reason.");
      }
      if (document.status === "verified" && document.reasonCode !== null) {
        throw new Error("Verified demo document cannot carry a correction reason.");
      }
    }
  }
  return document;
}

/** Normalizes metadata-only checklist records. File bytes, URLs and storage keys are rejected. */
export function normalizeDemoSchoolDocuments(value) {
  if (!Array.isArray(value)) return [];
  const ids = new Set();
  const result = [];
  for (const item of value) {
    try {
      validateDocument(item);
      if (ids.has(item.id)) continue;
      ids.add(item.id);
      result.push(Object.freeze({
        id: item.id,
        schoolId: item.schoolId,
        studentId: item.studentId,
        ...(Number.isSafeInteger(item.classId) && item.classId > 0 ? { classId: item.classId } : {}),
        documentType: item.documentType,
        status: item.status,
        createdAt: isoDate(item.createdAt, "Document creation date"),
        deliveredAt: item.deliveredAt === null ? null : isoDate(item.deliveredAt, "Document delivery date"),
        reviewedAt: item.reviewedAt === null ? null : isoDate(item.reviewedAt, "Document review date"),
        reviewedBy: item.reviewedBy,
        reasonCode: item.reasonCode,
      }));
    } catch {
      // Malformed local demo metadata is ignored, never promoted to an official document.
    }
  }
  return result;
}

/** Preserves the current local state and adds only missing demo seed records. */
export function mergeDemoSchoolDocumentSeeds(current, seeds) {
  const normalized = normalizeDemoSchoolDocuments(current);
  const ids = new Set(normalized.map((item) => item.id));
  for (const seed of normalizeDemoSchoolDocuments(seeds)) {
    if (ids.has(seed.id)) continue;
    normalized.push(seed);
    ids.add(seed.id);
  }
  return normalized;
}

export function canReadDemoSchoolDocument(document, actor) {
  if (!isRecord(document) || !isRecord(actor) || actor.status !== "active" ||
      actor.schoolSlug !== document.schoolId || !SCHOOL_ROLES.includes(actor.role)) return false;
  if (actor.role === "school_admin" || actor.role === "secretary") return true;
  if (actor.role === "guardian") {
    return Array.isArray(actor.linkedStudentIds) &&
      actor.linkedStudentIds.some((id) => Number(id) === document.studentId);
  }
  if (actor.role === "student") {
    return Array.isArray(actor.studentProfileIds) &&
      actor.studentProfileIds.some((id) => Number(id) === document.studentId);
  }
  return false;
}

export function registerDemoSchoolDocumentDelivery(documents, documentId, actor, deliveredAt) {
  if (!Array.isArray(documents)) throw new TypeError("Demo documents must be an array.");
  const index = documents.findIndex((item) => item.id === documentId);
  if (index < 0) throw new Error("Demo document does not exist.");
  const current = validateDocument(documents[index]);
  assertActor(actor, current.schoolId, ["guardian", "student", "secretary", "school_admin"]);
  if (!canReadDemoSchoolDocument(current, actor)) throw new Error("Actor cannot access this student's document.");
  if (!["pending", "correction_requested"].includes(current.status)) {
    throw new Error("Only pending or correction-requested demo documents can be delivered.");
  }
  const updated = Object.freeze({
    ...current,
    status: "received",
    deliveredAt: isoDate(deliveredAt, "Document delivery date"),
    reviewedAt: null,
    reviewedBy: null,
    reasonCode: null,
  });
  validateDocument(updated);
  const next = [...documents];
  next[index] = updated;
  return next;
}

/** @param {string | null} [reasonCode] */
export function reviewDemoSchoolDocument(documents, documentId, actor, decision, reviewedAt, reasonCode = null) {
  if (!Array.isArray(documents)) throw new TypeError("Demo documents must be an array.");
  const index = documents.findIndex((item) => item.id === documentId);
  if (index < 0) throw new Error("Demo document does not exist.");
  const current = validateDocument(documents[index]);
  assertActor(actor, current.schoolId, ["school_admin", "secretary"]);
  if (current.status !== "received") throw new Error("Only delivered demo documents can be reviewed.");
  if (!["verified", "correction_requested"].includes(decision)) {
    throw new TypeError("Demo document review decision is invalid.");
  }
  if (decision === "correction_requested" && !REVIEW_REASONS.has(reasonCode)) {
    throw new TypeError("A correction request requires an allowlisted reason.");
  }
  if (decision === "verified" && reasonCode !== null) {
    throw new TypeError("Verified demo documents cannot carry a correction reason.");
  }
  const updated = Object.freeze({
    ...current,
    status: decision,
    reviewedAt: isoDate(reviewedAt, "Document review date"),
    reviewedBy: actor.userId,
    reasonCode,
  });
  validateDocument(updated);
  const next = [...documents];
  next[index] = updated;
  return next;
}
