export const SCHOOL_ROLES = [
  "school_admin", "secretary", "coordinator", "teacher",
  "finance", "librarian", "operations", "student", "guardian",
] as const;
export type SchoolRole = typeof SCHOOL_ROLES[number];

export type SchoolTask = Readonly<{
  id: number; title: string; subject: string; due: string; done?: boolean; className: string; classId?: number; subjectId?: number;
}>;
export type SchoolTaskSubmission = Readonly<{
  id: number; taskId: number; studentId: number; classId: number; className: string;
  status: "Pendente" | "Entregue" | "Atrasada" | "Corrigida";
  submittedAt: string; feedback: string;
}>;
export type SchoolNoticeAcknowledgement = Readonly<{
  guardianId: number; acknowledgedAt: string;
}>;
export type SchoolNotice = Readonly<{
  id: number; title: string; body: string; date: string; audience: string;
  category?: string; requiresAcknowledgement?: boolean;
  acknowledgements?: readonly SchoolNoticeAcknowledgement[];
}>;
export type SchoolMaterial = Readonly<{
  id: number; title: string; subject: string; description: string; className: string; classId?: number; subjectId?: number;
}>;
export type SchoolEvent = Readonly<{
  id: number; title: string; date: string; time: string; audience: string; description: string;
}>;

export type SchoolClass = Readonly<{
  id: number; name: string; stage: string; year: number;
  shift: string; room: string; capacity?: number; status: "Ativa" | "Inativa";
}>;
export type SchoolStudentEmergencyContact = Readonly<{
  id: number; name: string; relationship: string; phone: string;
}>;
export type SchoolStudentHealthProfile = Readonly<{
  allergies: string; medications: string; healthPlan: string; bloodType: string;
  specialNeeds: string; notes: string;
}>;
export type SchoolStudentProfile = Readonly<{
  cpf: string; identityDocument: string; birthDate: string; address: string;
  health: SchoolStudentHealthProfile;
  emergencyContacts: readonly SchoolStudentEmergencyContact[];
  authorizedPickup: readonly string[];
  imageConsentStatus: "not_requested" | "granted" | "denied" | "revoked";
  imageConsentUpdatedAt: string | null;
}>;
export type SchoolStudent = Readonly<{
  id: number; name: string; className: string; classId?: number; enrollmentId?: number;
  status: string; profile?: SchoolStudentProfile;
}>;
export type SchoolStaffMember = Readonly<{ id: number; name: string; role: string; status: string; assignedClassIds?: readonly number[] }>;
export type SchoolDemoDocumentStatus = "pending" | "received" | "verified" | "correction_requested";
export type SchoolDemoDocument = Readonly<{
  id: string; schoolId: string; studentId: number; classId?: number;
  documentType: "birth_certificate" | "identity_document" | "proof_of_address" | "health_record";
  status: SchoolDemoDocumentStatus; createdAt: string; deliveredAt: string | null;
  reviewedAt: string | null; reviewedBy: string | null;
  reasonCode: "illegible" | "wrong_document" | "expired" | "incomplete" | "other" | null;
}>;
export type SchoolLessonRevision = Readonly<{
  revision: number; teacherId: number; teacher: string; updatedAt: string;
  content: string; activities: string; homework: string; notes: string;
}>;
export type SchoolLessonJournalEntry = Readonly<{
  id: number; classId: number; className: string; subjectId: number; subject: string;
  teacherId: number; teacher: string; lessonDate: string; content: string;
  activities: string; homework: string; notes: string; createdAt: string; updatedAt: string;
  revision: number; revisionHistory: readonly SchoolLessonRevision[];
}>;
export type SchoolCollectionActionType = "reminder" | "promise" | "negotiation" | "note";
export type SchoolCollectionAction = Readonly<{
  id: number; chargeId: number; studentId: number | null; student: string;
  type: SchoolCollectionActionType; channel: "portal"; promisedDate: string | null;
  note: string; message: string; actorRole: string; createdAt: string;
}>;
export type SchoolAdmissionStage = "contact" | "visit_scheduled" | "visit_done" | "preenrollment" | "enrolled" | "lost";
export type SchoolAdmissionLead = Readonly<{
  id: number; familyName: string; childLabel: string; segment: string; source: string;
  stage: SchoolAdmissionStage; createdAt: string; updatedAt: string; visitDate: string | null;
  nextActionDate: string | null; lostReason: string | null; notes: string;
}>;
export type SchoolEventKind = "passeio" | "formatura" | "festa" | "evento";
export type SchoolEventStatus = "Planejado" | "Inscrições abertas" | "Confirmado" | "Concluído" | "Cancelado";
export type SchoolEventAuthorization = "pending" | "authorized" | "declined";
export type SchoolEventParticipant = Readonly<{
  studentId: number; authorization: SchoolEventAuthorization; paid: number; paidAt: string | null; updatedAt: string | null;
}>;
export type SchoolEventTask = Readonly<{ id: number; text: string; owner: string; due: string | null; done: boolean }>;
export type SchoolEventItem = Readonly<{
  id: number; text: string; quantity: number; claims: readonly Readonly<{ studentId: number; quantity: number }>[];
}>;
/** Passeio, formatura, festa ou evento com participantes, checklist e lista de itens. */
export type SchoolPlannedEvent = Readonly<{
  id: number; kind: SchoolEventKind; title: string; date: string; time: string; place: string; description: string;
  audience: string; costPerStudent: number; deadline: string | null; requiresAuthorization: boolean;
  status: SchoolEventStatus; responsible: string;
  participants: readonly SchoolEventParticipant[]; checklist: readonly SchoolEventTask[]; items: readonly SchoolEventItem[];
}>;
export type SchoolAuditEvent = Readonly<{
  id: string; schoolId: string; actorId: string; actorRole: SchoolRole;
  eventType: string; entityType: string; entityId: string; occurredAt: string;
  metadata: Readonly<Record<string, string | number | boolean | null>>;
  previousHash: string | null; hash: string;
}>;
export type SchoolEnrollment = Readonly<{
  id: number; name: string; stage: string; className: string; classId?: number;
  status: string; documents: string; documentsRequired?: number; documentsReceived?: number;
  studentId?: number; confirmedAt?: string;
}>;
export type SchoolAttendance = Readonly<{
  id: number; student: string; className: string; date: string; status: string;
  studentId?: number; classId?: number;
}>;
export type SchoolBill = Readonly<{
  id: number; student: string; reference: string; due: string; amount: number; status: string;
  studentId?: number; planId?: number; competence?: string; category?: string; paidAmount?: number;
}>;
export type SchoolBillingPlan = Readonly<{
  id: number; studentId: number; student: string; monthlyAmount: number;
  dueDay: number; discountAmount: number; startCompetence: string; status: "Ativo" | "Suspenso" | "Encerrado";
}>;
export type SchoolPayment = Readonly<{
  id: number; chargeId: number; studentId?: number | null; student: string;
  amount: number; paidAt: string; method: string; note: string;
}>;
export type SchoolAcademicTerm = Readonly<{
  id: number; label: string; year: number; startDate: string; endDate: string; status: string;
}>;
export type SchoolSubject = Readonly<{ id: number; name: string; stage: string; weeklyHours: number; status?: "Ativa" | "Inativa" }>;
export type SchoolAssessment = Readonly<{
  id: number; title: string; subjectId: number; className: string; classId?: number;
  termId: number; date: string; weight: number; status: "Planejada" | "Aplicada" | "Encerrada";
}>;
export type SchoolGrade = Readonly<{
  id: number; assessmentId: number; studentId: number;
  score: number; feedback: string; updatedAt: string;
}>;
export type SchoolBook = Readonly<{ id: number; title: string; author: string; status: string; borrower: string }>;
export type SchoolAsset = Readonly<{ id: number; name: string; location: string; status: string }>;
export type SchoolPedagogicalPlan = Readonly<{ id: number; title: string; className: string; area: string; status: string }>;
export type SchoolFamilyMessage = Readonly<{ id: number; sender: string; subject: string; message: string; status: string; date: string; response?: string; answeredAt?: string }>;

export type SchoolDemoData = Readonly<{
  tasks: readonly SchoolTask[];
  notices: readonly SchoolNotice[];
  materials: readonly SchoolMaterial[];
  events: readonly SchoolEvent[];
}>;
export type SchoolOperationsData = Readonly<{
  students: readonly SchoolStudent[];
  classes: readonly SchoolClass[];
  staff: readonly SchoolStaffMember[];
  enrollments: readonly SchoolEnrollment[];
  attendance: readonly SchoolAttendance[];
  taskSubmissions: readonly SchoolTaskSubmission[];
  lessonJournal: readonly SchoolLessonJournalEntry[];
  bills: readonly SchoolBill[];
  billingPlans: readonly SchoolBillingPlan[];
  payments: readonly SchoolPayment[];
  academicTerms: readonly SchoolAcademicTerm[];
  subjects: readonly SchoolSubject[];
  assessments: readonly SchoolAssessment[];
  grades: readonly SchoolGrade[];
  books: readonly SchoolBook[];
  assets: readonly SchoolAsset[];
  plans: readonly SchoolPedagogicalPlan[];
  messages: readonly SchoolFamilyMessage[];
  demoDocumentChecklist: readonly SchoolDemoDocument[];
  auditEvents: readonly SchoolAuditEvent[];
  collectionActions: readonly SchoolCollectionAction[];
  admissionLeads: readonly SchoolAdmissionLead[];
  schoolEvents: readonly SchoolPlannedEvent[];
}>;
export type SchoolDemoStore = Readonly<{
  schemaVersion: 1;
  school: SchoolDemoData;
  operations: SchoolOperationsData;
}>;
