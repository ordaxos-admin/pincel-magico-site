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
export type SchoolNotice = Readonly<{
  id: number; title: string; body: string; date: string; audience: string;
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
export type SchoolStudent = Readonly<{ id: number; name: string; className: string; classId?: number; enrollmentId?: number; status: string }>;
export type SchoolStaffMember = Readonly<{ id: number; name: string; role: string; status: string; assignedClassIds?: readonly number[] }>;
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
export type SchoolFamilyMessage = Readonly<{ id: number; sender: string; subject: string; message: string; status: string; date: string }>;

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
}>;
export type SchoolDemoStore = Readonly<{
  schemaVersion: 1;
  school: SchoolDemoData;
  operations: SchoolOperationsData;
}>;
