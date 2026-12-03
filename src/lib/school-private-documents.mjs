import { SCHOOL_ROLES } from "./school-domain.ts";

export const SCHOOL_PRIVATE_DOCUMENT_TYPES = Object.freeze([
  "birth_certificate", "identity_document", "proof_of_address", "health_record",
  "enrollment_form", "student_photo", "other",
]);
export const SCHOOL_PRIVATE_DOCUMENT_MIME_TYPES = Object.freeze([
  "application/pdf", "image/jpeg", "image/png",
]);
export const MAX_SCHOOL_PRIVATE_DOCUMENT_BYTES = 25 * 1024 * 1024;
const MIME_EXTENSIONS = Object.freeze({
  "application/pdf": ["pdf"],
  "image/jpeg": ["jpg", "jpeg"],
  "image/png": ["png"],
});
const REVIEW_REASONS = new Set(["illegible", "wrong_document", "expired", "incomplete", "other"]);
const DOCUMENT_STATUSES = new Set(["pending_upload", "received", "verified", "rejected", "archived"]);
const IMMUTABLE_FIELDS = [
  "id", "schoolId", "studentId", "enrollmentId", "documentType",
  "storageObjectKey", "storageProvider", "private", "uploadedBy", "createdAt",
];

function isRecord(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}
function safeId(value, label) {
  const id = String(value ?? "");
  if (!/^[A-Za-z0-9_-]{1,96}$/.test(id)) throw new TypeError(label + " is invalid.");
  return id;
}
function safeSchoolId(value) {
  const id = String(value ?? "");
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id)) throw new TypeError("School id is invalid.");
  return id;
}
function safeFileName(value) {
  const name = String(value ?? "");
  if (!/^[A-Za-z0-9][A-Za-z0-9._-]{0,119}$/.test(name) || name.includes("..") || name.endsWith(".")) {
    throw new TypeError("Private document filename is invalid.");
  }
  return name;
}
function isoDate(value, label) {
  const date = new Date(value);
  if (typeof value !== "string" || !Number.isFinite(date.getTime())) throw new TypeError(label + " is invalid.");
  return date.toISOString();
}
function validateObjectKey(document) {
  const key = document.storageObjectKey;
  if (typeof key !== "string" || key.startsWith("/") || key.includes("\\") ||
      key.includes("://") || key.includes("..") || /%2e/i.test(key) || key.includes("?") || key.includes("#")) {
    throw new TypeError("Private object key is unsafe.");
  }
  const parts = key.split("/");
  const schoolId = safeSchoolId(document.schoolId);
  const documentId = safeId(document.id, "Document id");
  if (parts[0] !== "schools" || parts[1] !== schoolId || parts[parts.length - 2] !== documentId) {
    throw new TypeError("Private object key does not match its tenant and document id.");
  }
  if (document.studentId !== null && document.studentId !== undefined) {
    if (parts.length !== 7 || parts[2] !== "students" ||
        parts[3] !== safeId(document.studentId, "Student id") || parts[4] !== "documents") {
      throw new TypeError("Private student document key is invalid.");
    }
  } else {
    if (parts.length !== 7 || parts[2] !== "enrollments" ||
        parts[3] !== safeId(document.enrollmentId, "Enrollment id") || parts[4] !== "documents") {
      throw new TypeError("Private enrollment document key is invalid.");
    }
  }
  safeFileName(parts[6]);
  return key;
}
function validateDocumentBase(document) {
  if (!isRecord(document)) throw new TypeError("Private document must be an object.");
  safeId(document.id, "Document id");
  safeSchoolId(document.schoolId);
  if (!SCHOOL_PRIVATE_DOCUMENT_TYPES.includes(document.documentType)) throw new TypeError("Private document type is invalid.");
  if (document.studentId === null || document.studentId === undefined) {
    if (document.enrollmentId === null || document.enrollmentId === undefined) throw new TypeError("Document must belong to a student or enrollment.");
  } else safeId(document.studentId, "Student id");
  if (document.enrollmentId !== null && document.enrollmentId !== undefined) safeId(document.enrollmentId, "Enrollment id");
  safeId(document.uploadedBy, "Uploader id");
  isoDate(document.createdAt, "Document creation date");
  if (document.storageProvider !== "supabase-private" || document.private !== true) {
    throw new TypeError("School documents must use private storage.");
  }
  validateObjectKey(document);
  if (!DOCUMENT_STATUSES.has(document.status)) throw new TypeError("Private document status is invalid.");
  if (document.status === "pending_upload") {
    if ([document.storageReceiptId, document.sha256, document.mimeType, document.sizeBytes, document.uploadedAt].some((value) => value !== null)) {
      throw new Error("Pending document must not claim a completed upload.");
    }
  } else {
    if (typeof document.storageReceiptId !== "string" || !/^[A-Za-z0-9_-]{1,128}$/.test(document.storageReceiptId) ||
        typeof document.sha256 !== "string" || !/^[a-f0-9]{64}$/.test(document.sha256) ||
        !SCHOOL_PRIVATE_DOCUMENT_MIME_TYPES.includes(document.mimeType) ||
        !Number.isSafeInteger(document.sizeBytes) || document.sizeBytes < 1 ||
        document.sizeBytes > MAX_SCHOOL_PRIVATE_DOCUMENT_BYTES) {
      throw new Error("Stored document receipt metadata is incomplete or invalid.");
    }
    isoDate(document.uploadedAt, "Upload date");
  }
  if (["pending_upload", "received"].includes(document.status)) {
    if ([document.reviewedBy, document.reviewedAt, document.reviewDecision, document.reviewReasonCode].some((value) => value !== null)) {
      throw new Error("Unreviewed document contains review metadata.");
    }
  } else if (["verified", "rejected"].includes(document.status) ||
      (document.status === "archived" && document.reviewDecision !== null)) {
    safeId(document.reviewedBy, "Reviewer id");
    isoDate(document.reviewedAt, "Review date");
    if (document.reviewDecision !== document.status && document.status !== "archived") {
      throw new Error("Document review status does not match its decision.");
    }
    if (document.reviewDecision === "rejected" && !REVIEW_REASONS.has(document.reviewReasonCode)) {
      throw new Error("Rejected document reason is invalid.");
    }
    if (document.reviewDecision === "verified" && document.reviewReasonCode !== null) {
      throw new Error("Verified document cannot carry a rejection reason.");
    }
  }
  if (document.status === "archived") {
    safeId(document.archivedBy, "Archiver id");
    isoDate(document.archivedAt, "Archive date");
  } else if (document.archivedBy !== null || document.archivedAt !== null) {
    throw new Error("Non-archived document contains archive metadata.");
  }
}
function validateUploadReceipt(document, receipt) {
  if (!isRecord(receipt)) throw new TypeError("A private storage receipt is required.");
  const allowed = new Set(["provider", "private", "objectKey", "storageReceiptId", "sha256", "mimeType", "sizeBytes", "uploadedAt"]);
  if (Object.keys(receipt).some((key) => !allowed.has(key))) throw new TypeError("Storage receipt contains unsupported fields.");
  if (receipt.provider !== "supabase-private" || receipt.private !== true || receipt.objectKey !== document.storageObjectKey) {
    throw new Error("Storage receipt must confirm the exact private object key.");
  }
  if (typeof receipt.storageReceiptId !== "string" || !/^[A-Za-z0-9_-]{1,128}$/.test(receipt.storageReceiptId)) {
    throw new TypeError("Private storage receipt id is invalid.");
  }
  if (typeof receipt.sha256 !== "string" || !/^[a-f0-9]{64}$/i.test(receipt.sha256)) throw new TypeError("Document SHA-256 is invalid.");
  if (!SCHOOL_PRIVATE_DOCUMENT_MIME_TYPES.includes(receipt.mimeType)) throw new TypeError("Document MIME type is not allowed.");
  if (!Number.isSafeInteger(receipt.sizeBytes) || receipt.sizeBytes < 1 ||
      receipt.sizeBytes > MAX_SCHOOL_PRIVATE_DOCUMENT_BYTES) throw new RangeError("Private document size is outside the allowed limit.");
  const extension = document.storageObjectKey.split(".").pop().toLowerCase();
  if (!MIME_EXTENSIONS[receipt.mimeType].includes(extension)) throw new TypeError("Document extension and MIME type do not match.");
  return {
    storageReceiptId: receipt.storageReceiptId,
    sha256: receipt.sha256.toLowerCase(),
    mimeType: receipt.mimeType,
    sizeBytes: receipt.sizeBytes,
    uploadedAt: isoDate(receipt.uploadedAt, "Upload date"),
  };
}

export function buildSchoolPrivateDocumentObjectKey(input) {
  const schoolId = safeSchoolId(input?.schoolId);
  const documentId = safeId(input?.documentId, "Document id");
  const fileName = safeFileName(input?.fileName);
  if (input.studentId !== null && input.studentId !== undefined) {
    return "schools/" + schoolId + "/students/" + safeId(input.studentId, "Student id") +
      "/documents/" + documentId + "/" + fileName;
  }
  if (input.enrollmentId !== null && input.enrollmentId !== undefined) {
    return "schools/" + schoolId + "/enrollments/" + safeId(input.enrollmentId, "Enrollment id") +
      "/documents/" + documentId + "/" + fileName;
  }
  throw new TypeError("Document object key requires a student or enrollment id.");
}

export function createSchoolPrivateDocumentDraft(input) {
  if (!isRecord(input)) throw new TypeError("Private document draft input is required.");
  const forbidden = ["publicUrl", "url", "dataUrl", "base64", "fileBytes", "content", "file"];
  if (forbidden.some((key) => Object.hasOwn(input, key))) throw new TypeError("Private document metadata must not contain file bytes or public URLs.");
  const document = {
    id: safeId(input.id, "Document id"),
    schoolId: safeSchoolId(input.schoolId),
    studentId: input.studentId === null || input.studentId === undefined ? null : safeId(input.studentId, "Student id"),
    enrollmentId: input.enrollmentId === null || input.enrollmentId === undefined ? null : safeId(input.enrollmentId, "Enrollment id"),
    documentType: input.documentType,
    storageObjectKey: input.storageObjectKey || buildSchoolPrivateDocumentObjectKey({ ...input, documentId: input.id }),
    storageProvider: "supabase-private",
    private: true,
    status: "pending_upload",
    uploadedBy: safeId(input.uploadedBy, "Uploader id"),
    createdAt: isoDate(input.createdAt, "Document creation date"),
    storageReceiptId: null,
    sha256: null,
    mimeType: null,
    sizeBytes: null,
    uploadedAt: null,
    reviewedBy: null,
    reviewedAt: null,
    reviewDecision: null,
    reviewReasonCode: null,
    archivedBy: null,
    archivedAt: null,
  };
  validateDocumentBase(document);
  return Object.freeze(document);
}

export function completeSchoolPrivateDocumentUpload(draft, receipt) {
  validateDocumentBase(draft);
  if (draft.status !== "pending_upload") throw new Error("Only a pending private document can be uploaded.");
  const upload = validateUploadReceipt(draft, receipt);
  const completed = Object.freeze({ ...draft, ...upload, status: "received" });
  validateDocumentBase(completed);
  return completed;
}

function assertActor(actor, document, allowedRoles) {
  if (!isRecord(actor) || actor.status !== "active" || actor.schoolSlug !== document.schoolId ||
      !SCHOOL_ROLES.includes(actor.role) || !allowedRoles.includes(actor.role)) {
    throw new Error("Actor is not authorized for this private document.");
  }
  safeId(actor.userId, "Actor id");
}
export function reviewSchoolPrivateDocument(document, actor, decision, reviewedAt, reasonCode = null) {
  validateDocumentBase(document);
  assertActor(actor, document, ["school_admin", "secretary"]);
  if (document.status !== "received") throw new Error("Only received documents can be reviewed.");
  if (!["verified", "rejected"].includes(decision)) throw new TypeError("Document review decision is invalid.");
  if (decision === "rejected" && !REVIEW_REASONS.has(reasonCode)) throw new TypeError("Rejected documents require an allowlisted reason.");
  if (decision === "verified" && reasonCode !== null) throw new TypeError("Verified documents must not carry a rejection reason.");
  const reviewed = Object.freeze({
    ...document,
    status: decision,
    reviewedBy: actor.userId,
    reviewedAt: isoDate(reviewedAt, "Review date"),
    reviewDecision: decision,
    reviewReasonCode: reasonCode,
  });
  validateDocumentBase(reviewed);
  return reviewed;
}

export function archiveSchoolPrivateDocument(document, actor, archivedAt) {
  validateDocumentBase(document);
  assertActor(actor, document, ["school_admin"]);
  if (!["received", "verified", "rejected"].includes(document.status)) throw new Error("Document cannot be archived from its current state.");
  const archived = Object.freeze({
    ...document,
    status: "archived",
    archivedBy: actor.userId,
    archivedAt: isoDate(archivedAt, "Archive date"),
  });
  validateDocumentBase(archived);
  return archived;
}

export function appendSchoolPrivateDocument(documents, document) {
  if (!Array.isArray(documents)) throw new TypeError("Private documents must be an array.");
  validateDocumentBase(document);
  if (documents.some((item) => item.id === document.id)) throw new Error("Private document id already exists.");
  return [...documents, document];
}

export function replaceSchoolPrivateDocument(documents, updated) {
  if (!Array.isArray(documents)) throw new TypeError("Private documents must be an array.");
  validateDocumentBase(updated);
  const index = documents.findIndex((item) => item.id === updated.id);
  if (index < 0) throw new Error("Private document does not exist.");
  const current = documents[index];
  validateDocumentBase(current);
  for (const field of IMMUTABLE_FIELDS) {
    if (current[field] !== updated[field]) throw new Error("Private document identity is immutable: " + field);
  }
  const transitions = {
    pending_upload: ["received"],
    received: ["verified", "rejected", "archived"],
    verified: ["archived"],
    rejected: ["archived"],
    archived: [],
  };
  if (!transitions[current.status]?.includes(updated.status)) throw new Error("Private document status transition is not allowed.");
  const next = [...documents];
  next[index] = updated;
  return next;
}

export function canManageSchoolPrivateDocument(actor, schoolId) {
  return isRecord(actor) && actor.status === "active" && actor.schoolSlug === schoolId &&
    SCHOOL_ROLES.includes(actor.role) && ["school_admin", "secretary"].includes(actor.role);
}
export function canReadSchoolPrivateDocument(document, actor) {
  if (!isRecord(document) || !isRecord(actor) || actor.status !== "active" || actor.schoolSlug !== document.schoolId ||
      !SCHOOL_ROLES.includes(actor.role)) return false;
  if (actor.role === "school_admin" || actor.role === "secretary") return true;
  if (!document.studentId) return false;
  if (actor.role === "student") return Array.isArray(actor.studentProfileIds) &&
    actor.studentProfileIds.some((id) => String(id) === String(document.studentId));
  if (actor.role === "guardian") return Array.isArray(actor.linkedStudentIds) &&
    actor.linkedStudentIds.some((id) => String(id) === String(document.studentId));
  return false;
}
export function canArchiveSchoolPrivateDocument(actor, schoolId) {
  return isRecord(actor) && actor.status === "active" && actor.schoolSlug === schoolId &&
    actor.role === "school_admin";
}
