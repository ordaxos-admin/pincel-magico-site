import test from "node:test";
import assert from "node:assert/strict";
import { initialOperationsData } from "../src/lib/school-demo-defaults.mjs";
import {
  SCHOOL_DEMO_DOCUMENT_TYPES,
  normalizeDemoSchoolDocuments,
  mergeDemoSchoolDocumentSeeds,
  canReadDemoSchoolDocument,
  registerDemoSchoolDocumentDelivery,
  reviewDemoSchoolDocument,
} from "../src/lib/school-document-checklist.mjs";
import { appendSchoolAuditEvent, verifySchoolAuditChain } from "../src/lib/school-audit-log.mjs";

const documentSeed = initialOperationsData.demoDocumentChecklist[0];
const guardian = {
  userId: "guardian-demo",
  role: "guardian",
  status: "active",
  schoolSlug: "pincelmagico",
  linkedStudentIds: [1],
};
const secretary = {
  userId: "secretary-demo",
  role: "secretary",
  status: "active",
  schoolSlug: "pincelmagico",
};
const otherGuardian = { ...guardian, userId: "other-family", linkedStudentIds: [2] };
const deliveredAt = "2026-12-04T12:00:00.000Z";
const reviewedAt = "2026-12-04T12:05:00.000Z";

test("seeds the four required demo document types for the linked student", () => {
  const documents = normalizeDemoSchoolDocuments(initialOperationsData.demoDocumentChecklist.filter((item) => item.studentId === 1));
  assert.equal(documents.length, 4);
  assert.deepEqual(documents.map((item) => item.documentType), [...SCHOOL_DEMO_DOCUMENT_TYPES]);
  assert.ok(documents.every((item) => item.studentId === 1 && item.status === "pending"));
});

test("normalization removes malformed records and never promotes file bytes or public URLs", () => {
  const valid = { ...documentSeed };
  const invalidFile = { ...documentSeed, id: "unsafe-file", fileBytes: "secret" };
  const invalidUrl = { ...documentSeed, id: "unsafe-url", publicUrl: "https://example.invalid/document.pdf" };
  const documents = normalizeDemoSchoolDocuments([valid, invalidFile, invalidUrl, null]);
  assert.deepEqual(documents.map((item) => item.id), [valid.id]);
  assert.throws(() => registerDemoSchoolDocumentDelivery(
    [{ ...documentSeed, file: { name: "document.pdf" } }],
    documentSeed.id,
    guardian,
    deliveredAt,
  ), /metadata only/);
});

test("guardian can read and deliver only documents linked to their own student", () => {
  const documents = [documentSeed, { ...documentSeed, id: "other-student-doc", studentId: 2 }];
  assert.equal(canReadDemoSchoolDocument(documentSeed, guardian), true);
  assert.equal(canReadDemoSchoolDocument(documents[1], guardian), false);
  assert.throws(() => registerDemoSchoolDocumentDelivery(
    documents,
    "other-student-doc",
    guardian,
    deliveredAt,
  ), /cannot access/);
  assert.throws(() => registerDemoSchoolDocumentDelivery(
    documents,
    documentSeed.id,
    otherGuardian,
    deliveredAt,
  ), /cannot access/);
});

test("guardian delivery changes pending metadata to received without attaching an uploaded file", () => {
  const documents = registerDemoSchoolDocumentDelivery([documentSeed], documentSeed.id, guardian, deliveredAt);
  assert.equal(documents[0].status, "received");
  assert.equal(documents[0].deliveredAt, new Date(deliveredAt).toISOString());
  assert.equal(documents[0].reviewedAt, null);
  assert.equal("file" in documents[0], false);
  assert.equal("publicUrl" in documents[0], false);
});

test("only secretary or direction can review a received document", () => {
  const received = registerDemoSchoolDocumentDelivery([documentSeed], documentSeed.id, guardian, deliveredAt);
  assert.throws(() => reviewDemoSchoolDocument(received, documentSeed.id, guardian, "verified", reviewedAt), /not authorized/);
  const verified = reviewDemoSchoolDocument(received, documentSeed.id, secretary, "verified", reviewedAt);
  assert.equal(verified[0].status, "verified");
  assert.equal(verified[0].reviewedBy, secretary.userId);
  assert.equal(verified[0].reasonCode, null);
});

test("correction requests require an allowlisted reason and retain review metadata", () => {
  const received = registerDemoSchoolDocumentDelivery([documentSeed], documentSeed.id, guardian, deliveredAt);
  assert.throws(() => reviewDemoSchoolDocument(received, documentSeed.id, secretary, "correction_requested", reviewedAt), /allowlisted reason/);
  assert.throws(() => reviewDemoSchoolDocument(received, documentSeed.id, secretary, "correction_requested", reviewedAt, "arbitrary"), /allowlisted reason/);
  const corrected = reviewDemoSchoolDocument(received, documentSeed.id, secretary, "correction_requested", reviewedAt, "incomplete");
  assert.equal(corrected[0].status, "correction_requested");
  assert.equal(corrected[0].reviewedBy, secretary.userId);
  assert.equal(corrected[0].reasonCode, "incomplete");
});

test("new delivery after correction returns to received and clears only the current review state", () => {
  const received = registerDemoSchoolDocumentDelivery([documentSeed], documentSeed.id, guardian, deliveredAt);
  const correction = reviewDemoSchoolDocument(received, documentSeed.id, secretary, "correction_requested", reviewedAt, "incomplete");
  const resubmitted = registerDemoSchoolDocumentDelivery(correction, documentSeed.id, guardian, "2026-12-04T13:00:00.000Z");
  assert.equal(resubmitted[0].status, "received");
  assert.equal(resubmitted[0].reviewedAt, null);
  assert.equal(resubmitted[0].reviewedBy, null);
  assert.equal(resubmitted[0].reasonCode, null);
  assert.equal(resubmitted[0].deliveredAt, "2026-12-04T13:00:00.000Z");
});

test("verified records cannot be delivered or reviewed again", () => {
  const received = registerDemoSchoolDocumentDelivery([documentSeed], documentSeed.id, guardian, deliveredAt);
  const verified = reviewDemoSchoolDocument(received, documentSeed.id, secretary, "verified", reviewedAt);
  assert.throws(() => registerDemoSchoolDocumentDelivery(verified, documentSeed.id, guardian, reviewedAt), /Only pending or correction-requested/);
  assert.throws(() => reviewDemoSchoolDocument(verified, documentSeed.id, secretary, "verified", reviewedAt), /Only delivered/);
});

test("seed merge preserves local progress and adds only missing records", () => {
  const delivered = registerDemoSchoolDocumentDelivery([documentSeed], documentSeed.id, guardian, deliveredAt);
  const merged = mergeDemoSchoolDocumentSeeds(delivered, initialOperationsData.demoDocumentChecklist);
  assert.equal(merged.length, initialOperationsData.demoDocumentChecklist.length);
  assert.equal(merged.find((item) => item.id === documentSeed.id).status, "received");
  assert.ok(merged.some((item) => item.documentType === "health_record"));
});

test("document history uses the existing hash-chained audit log", async () => {
  const received = registerDemoSchoolDocumentDelivery([documentSeed], documentSeed.id, guardian, deliveredAt);
  const verified = reviewDemoSchoolDocument(received, documentSeed.id, secretary, "verified", reviewedAt);
  const first = await appendSchoolAuditEvent([], {
    id: "demo-document-delivery-event",
    schoolId: "pincelmagico",
    actorId: guardian.userId,
    actorRole: guardian.role,
    eventType: "document.registered",
    entityType: "document",
    entityId: documentSeed.id,
    occurredAt: deliveredAt,
    metadata: { studentId: 1, classId: 2, documentId: documentSeed.id, documentType: documentSeed.documentType, status: "received" },
  }, { expectedSchoolId: "pincelmagico" });
  const full = await appendSchoolAuditEvent(first, {
    id: "demo-document-reviewed-event",
    schoolId: "pincelmagico",
    actorId: secretary.userId,
    actorRole: secretary.role,
    eventType: "document.reviewed",
    entityType: "document",
    entityId: documentSeed.id,
    occurredAt: reviewedAt,
    metadata: { studentId: 1, classId: 2, documentId: documentSeed.id, documentType: documentSeed.documentType, status: "verified" },
  }, { expectedSchoolId: "pincelmagico" });
  assert.equal(verified[0].status, "verified");
  assert.equal(full.length, 2);
  assert.equal(full[1].previousHash, full[0].hash);
  assert.equal((await verifySchoolAuditChain(full)).valid, true);
});
