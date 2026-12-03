import test from "node:test";
import assert from "node:assert/strict";
import {
  buildSchoolPrivateDocumentObjectKey,
  createSchoolPrivateDocumentDraft,
  completeSchoolPrivateDocumentUpload,
  reviewSchoolPrivateDocument,
  archiveSchoolPrivateDocument,
  appendSchoolPrivateDocument,
  replaceSchoolPrivateDocument,
  canReadSchoolPrivateDocument,
  canManageSchoolPrivateDocument,
  canArchiveSchoolPrivateDocument,
  MAX_SCHOOL_PRIVATE_DOCUMENT_BYTES,
} from "../src/lib/school-private-documents.mjs";

const draft = (overrides = {}) => createSchoolPrivateDocumentDraft({
  id: "doc_1",
  schoolId: "pincelmagico",
  studentId: 11,
  enrollmentId: 88,
  documentType: "identity_document",
  uploadedBy: "secretary_1",
  createdAt: "2026-12-02T10:00:00.000Z",
  fileName: "identity.pdf",
  ...overrides,
});
const receipt = (document, overrides = {}) => ({
  provider: "supabase-private",
  private: true,
  objectKey: document.storageObjectKey,
  storageReceiptId: "receipt_1",
  sha256: "a".repeat(64),
  mimeType: "application/pdf",
  sizeBytes: 2048,
  uploadedAt: "2026-12-02T10:01:00.000Z",
  ...overrides,
});
const secretary = { userId: "secretary_1", schoolSlug: "pincelmagico", role: "secretary", status: "active" };
const admin = { userId: "admin_1", schoolSlug: "pincelmagico", role: "school_admin", status: "active" };

test("builds tenant-scoped private object keys for student and pre-enrollment documents", () => {
  assert.equal(
    buildSchoolPrivateDocumentObjectKey({ schoolId: "pincelmagico", studentId: 11, documentId: "doc_1", fileName: "identity.pdf" }),
    "schools/pincelmagico/students/11/documents/doc_1/identity.pdf",
  );
  assert.equal(
    buildSchoolPrivateDocumentObjectKey({ schoolId: "pincelmagico", enrollmentId: 88, documentId: "doc_2", fileName: "form.pdf" }),
    "schools/pincelmagico/enrollments/88/documents/doc_2/form.pdf",
  );
});

test("creates a pending metadata-only draft with no public URL or file bytes", () => {
  const item = draft();
  assert.equal(item.status, "pending_upload");
  assert.equal(item.private, true);
  assert.equal(item.storageProvider, "supabase-private");
  assert.equal(item.sha256, null);
  assert.equal(item.sizeBytes, null);
  assert.equal(Object.hasOwn(item, "publicUrl"), false);
  assert.equal(Object.hasOwn(item, "fileBytes"), false);
});

test("rejects path traversal, public URLs, embedded file bytes and unsupported document types", () => {
  assert.throws(() => draft({ fileName: "../public.pdf" }), /filename is invalid/);
  assert.throws(() => draft({ storageObjectKey: "https://public.example/document.pdf" }), /object key is unsafe/);
  assert.throws(() => draft({ publicUrl: "https://public.example/document.pdf" }), /must not contain file bytes or public URLs/);
  assert.throws(() => draft({ fileBytes: new Uint8Array([1, 2, 3]) }), /must not contain file bytes or public URLs/);
  assert.throws(() => draft({ documentType: "executable" }), /type is invalid/);
  assert.throws(() => buildSchoolPrivateDocumentObjectKey({ schoolId: "../other", studentId: 1, documentId: "doc_1", fileName: "x.pdf" }), /School id is invalid/);
});

test("completes upload only from an exact private storage receipt", () => {
  const pending = draft();
  const received = completeSchoolPrivateDocumentUpload(pending, receipt(pending));
  assert.equal(received.status, "received");
  assert.equal(received.sha256, "a".repeat(64));
  assert.equal(received.sizeBytes, 2048);
  assert.equal(received.private, true);
  assert.equal(pending.status, "pending_upload");
});

test("rejects public, mismatched, oversized or invalid upload receipts", () => {
  const pending = draft();
  assert.throws(() => completeSchoolPrivateDocumentUpload(pending, receipt(pending, { private: false })), /exact private object key/);
  assert.throws(() => completeSchoolPrivateDocumentUpload(pending, receipt(pending, { objectKey: "schools/other/students/11/documents/doc_1/identity.pdf" })), /exact private object key/);
  assert.throws(() => completeSchoolPrivateDocumentUpload(pending, receipt(pending, { sizeBytes: MAX_SCHOOL_PRIVATE_DOCUMENT_BYTES + 1 })), /size is outside/);
  assert.throws(() => completeSchoolPrivateDocumentUpload(pending, receipt(pending, { sha256: "bad" })), /SHA-256 is invalid/);
  assert.throws(() => completeSchoolPrivateDocumentUpload(pending, receipt(pending, { mimeType: "application/x-msdownload" })), /MIME type is not allowed/);
  assert.throws(() => completeSchoolPrivateDocumentUpload(pending, receipt(pending, { mimeType: "image/jpeg" })), /extension and MIME/);
});

test("secretary reviews received documents and admin archives with immutable identity", () => {
  const pending = draft();
  const received = completeSchoolPrivateDocumentUpload(pending, receipt(pending));
  const reviewed = reviewSchoolPrivateDocument(received, secretary, "verified", "2026-12-02T10:05:00.000Z");
  const archived = archiveSchoolPrivateDocument(reviewed, admin, "2026-12-02T10:06:00.000Z");
  let documents = appendSchoolPrivateDocument([], pending);
  documents = replaceSchoolPrivateDocument(documents, received);
  documents = replaceSchoolPrivateDocument(documents, reviewed);
  documents = replaceSchoolPrivateDocument(documents, archived);
  assert.equal(documents[0].status, "archived");
  assert.equal(documents[0].reviewDecision, "verified");
  assert.equal(documents[0].archivedBy, "admin_1");
  assert.throws(() => replaceSchoolPrivateDocument(documents, { ...archived, storageObjectKey: "schools/pincelmagico/students/11/documents/doc_1/changed.pdf" }), /identity is immutable/);
});

test("rejects documents with a reason and denies unauthorized review or archive", () => {
  const pending = draft();
  const received = completeSchoolPrivateDocumentUpload(pending, receipt(pending));
  const rejected = reviewSchoolPrivateDocument(received, secretary, "rejected", "2026-12-02T10:05:00.000Z", "illegible");
  assert.equal(rejected.status, "rejected");
  assert.equal(rejected.reviewReasonCode, "illegible");
  assert.throws(() => reviewSchoolPrivateDocument(received, { ...secretary, role: "teacher" }, "verified", "2026-12-02T10:05:00.000Z"), /not authorized/);
  assert.throws(() => reviewSchoolPrivateDocument(received, secretary, "rejected", "2026-12-02T10:05:00.000Z"), /allowlisted reason/);
  assert.throws(() => archiveSchoolPrivateDocument(received, secretary, "2026-12-02T10:06:00.000Z"), /not authorized/);
  const verified = reviewSchoolPrivateDocument(received, secretary, "verified", "2026-12-02T10:05:00.000Z");
  assert.throws(() => replaceSchoolPrivateDocument([pending], verified), /transition is not allowed/);
});

test("document access is tenant scoped and limited to administration, student and linked guardian", () => {
  const item = draft();
  assert.equal(canReadSchoolPrivateDocument(item, admin), true);
  assert.equal(canReadSchoolPrivateDocument(item, secretary), true);
  assert.equal(canReadSchoolPrivateDocument(item, { userId: "student_1", schoolSlug: "pincelmagico", role: "student", status: "active", studentProfileIds: [11] }), true);
  assert.equal(canReadSchoolPrivateDocument(item, { userId: "guardian_1", schoolSlug: "pincelmagico", role: "guardian", status: "active", linkedStudentIds: ["11"] }), true);
  assert.equal(canReadSchoolPrivateDocument(item, { userId: "teacher_1", schoolSlug: "pincelmagico", role: "teacher", status: "active", assignedClassIds: [2] }), false);
  assert.equal(canReadSchoolPrivateDocument(item, { userId: "finance_1", schoolSlug: "pincelmagico", role: "finance", status: "active" }), false);
  assert.equal(canReadSchoolPrivateDocument(item, { ...secretary, schoolSlug: "another-school" }), false);
  assert.equal(canReadSchoolPrivateDocument(item, { ...secretary, status: "suspended" }), false);
  assert.equal(canManageSchoolPrivateDocument(secretary, "pincelmagico"), true);
  assert.equal(canManageSchoolPrivateDocument({ ...secretary, role: "finance" }, "pincelmagico"), false);
  assert.equal(canArchiveSchoolPrivateDocument(admin, "pincelmagico"), true);
  assert.equal(canArchiveSchoolPrivateDocument(secretary, "pincelmagico"), false);
});

test("document collection append is unique and immutable transitions are enforced", () => {
  const first = draft();
  const list = appendSchoolPrivateDocument([], first);
  assert.equal(list.length, 1);
  assert.throws(() => appendSchoolPrivateDocument(list, first), /id already exists/);
  const received = completeSchoolPrivateDocumentUpload(first, receipt(first));
  assert.equal(replaceSchoolPrivateDocument(list, received)[0].status, "received");
});
