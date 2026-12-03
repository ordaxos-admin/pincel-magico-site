import "server-only";

import { createClient } from "./server";
import { getSchoolMembership } from "./school-access";

export const ENROLLMENT_QUEUE_STATUSES = [
  "pre_enrollment",
  "under_review",
  "awaiting_documents",
  "documents_review",
  "approved",
  "waitlisted",
] as const;

export type EnrollmentQueueStatus = typeof ENROLLMENT_QUEUE_STATUSES[number];

export type SchoolEnrollmentSummary = Readonly<{
  id: string;
  protocolNumber: string;
  applicantFullName: string;
  applicantBirthDate: string | null;
  educationStageId: string;
  academicYearId: string;
  requestedClassId: string | null;
  studentId: string | null;
  status: string;
  requestedAt: string;
  reviewedAt: string | null;
  confirmedAt: string | null;
}>;

export type SchoolEnrollmentDocument = Readonly<{
  id: string;
  documentType: string;
  originalFileName: string;
  status: string;
  uploadedAt: string | null;
  reviewedAt: string | null;
  reviewReason: string | null;
}>;

export type SchoolEnrollmentContact = Readonly<{
  contactId: string;
  fullName: string;
  email: string | null;
  phone: string | null;
  relationship: string;
  isLegalResponsible: boolean;
  isActive: boolean;
  isFinancialResponsible: boolean;
  isPrimary: boolean;
}>;

export type SchoolEnrollmentDetail = Readonly<{
  enrollment: SchoolEnrollmentSummary;
  documents: readonly SchoolEnrollmentDocument[];
  contacts: readonly SchoolEnrollmentContact[];
}>;

export class SchoolEnrollmentServiceError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(message: string, status = 400, code = "school_enrollment_error") {
    super(message);
    this.name = "SchoolEnrollmentServiceError";
    this.status = status;
    this.code = code;
  }
}

const OPEN_STATUSES = new Set<string>(ENROLLMENT_QUEUE_STATUSES);

function assertEnrollmentManager(role: string) {
  if (role !== "school_admin" && role !== "secretary") {
    throw new SchoolEnrollmentServiceError(
      "Somente Direção e Secretaria podem consultar ou confirmar matrículas.",
      403,
      "forbidden",
    );
  }
}

async function requireEnrollmentManager(schoolSlug: string) {
  const membership = await getSchoolMembership(schoolSlug);
  if (!membership) {
    throw new SchoolEnrollmentServiceError(
      "Sessão ou vínculo escolar ativo não encontrado.",
      401,
      "unauthorized",
    );
  }
  assertEnrollmentManager(membership.role);
  return membership;
}

function mapSummary(row: Record<string, unknown>): SchoolEnrollmentSummary {
  return Object.freeze({
    id: String(row.id),
    protocolNumber: String(row.protocol_number),
    applicantFullName: String(row.applicant_full_name),
    applicantBirthDate: typeof row.applicant_birth_date === "string" ? row.applicant_birth_date : null,
    educationStageId: String(row.education_stage_id),
    academicYearId: String(row.academic_year_id),
    requestedClassId: typeof row.requested_class_id === "string" ? row.requested_class_id : null,
    studentId: typeof row.student_id === "string" ? row.student_id : null,
    status: String(row.status),
    requestedAt: String(row.requested_at),
    reviewedAt: typeof row.reviewed_at === "string" ? row.reviewed_at : null,
    confirmedAt: typeof row.confirmed_at === "string" ? row.confirmed_at : null,
  });
}

export async function listSchoolEnrollmentQueue(
  schoolSlug: string,
  requestedStatuses?: readonly string[],
): Promise<readonly SchoolEnrollmentSummary[]> {
  const membership = await requireEnrollmentManager(schoolSlug);
  const statuses = requestedStatuses?.length
    ? [...new Set(requestedStatuses)]
    : [...ENROLLMENT_QUEUE_STATUSES];

  if (statuses.some((status) => !OPEN_STATUSES.has(status))) {
    throw new SchoolEnrollmentServiceError(
      "A fila aceita apenas estados de matrícula em andamento.",
      400,
      "invalid_enrollment_status",
    );
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("enrollments")
    .select(
      "id, protocol_number, applicant_full_name, applicant_birth_date, education_stage_id, academic_year_id, requested_class_id, student_id, status, requested_at, reviewed_at, confirmed_at",
    )
    .eq("school_id", membership.schoolId)
    .in("status", statuses)
    .order("requested_at", { ascending: true })
    .limit(100);

  if (error) {
    throw new SchoolEnrollmentServiceError(
      "Não foi possível carregar a fila de matrículas.",
      503,
      "enrollment_query_failed",
    );
  }

  return Object.freeze((data ?? []).map((row) => mapSummary(row as Record<string, unknown>)));
}

export async function getSchoolEnrollmentDetail(
  schoolSlug: string,
  enrollmentId: string,
): Promise<SchoolEnrollmentDetail> {
  const membership = await requireEnrollmentManager(schoolSlug);
  const supabase = await createClient();

  const { data: row, error } = await supabase
    .from("enrollments")
    .select(
      "id, protocol_number, applicant_full_name, applicant_birth_date, education_stage_id, academic_year_id, requested_class_id, student_id, status, requested_at, reviewed_at, confirmed_at",
    )
    .eq("school_id", membership.schoolId)
    .eq("id", enrollmentId)
    .maybeSingle();

  if (error || !row) {
    throw new SchoolEnrollmentServiceError(
      "Matrícula não encontrada nesta escola.",
      404,
      "enrollment_not_found",
    );
  }

  const [{ data: documents, error: documentsError }, { data: links, error: linksError }] =
    await Promise.all([
      supabase
        .from("student_documents")
        .select("id, document_type, original_file_name, status, uploaded_at, reviewed_at, review_reason")
        .eq("school_id", membership.schoolId)
        .eq("enrollment_id", enrollmentId)
        .order("created_at", { ascending: true }),
      supabase
        .from("enrollment_contacts")
        .select("contact_id, relationship, is_legal_responsible, is_financial_responsible, is_primary")
        .eq("school_id", membership.schoolId)
        .eq("enrollment_id", enrollmentId),
    ]);

  if (documentsError || linksError) {
    throw new SchoolEnrollmentServiceError(
      "Não foi possível carregar documentos e responsáveis da matrícula.",
      503,
      "enrollment_detail_failed",
    );
  }

  const contactIds = [...new Set((links ?? []).map((link) => String(link.contact_id)))];
  const { data: contacts, error: contactsError } = contactIds.length
    ? await supabase
        .from("school_contacts")
        .select("id, full_name, email, phone, contact_status")
        .eq("school_id", membership.schoolId)
        .in("id", contactIds)
    : { data: [], error: null };

  if (contactsError) {
    throw new SchoolEnrollmentServiceError(
      "Não foi possível carregar os contatos responsáveis.",
      503,
      "enrollment_contacts_failed",
    );
  }

  const contactsById = new Map(
    (contacts ?? []).map((contact) => [String(contact.id), contact]),
  );

  const mappedDocuments = (documents ?? []).map((document) =>
    Object.freeze({
      id: String(document.id),
      documentType: String(document.document_type),
      originalFileName: String(document.original_file_name),
      status: String(document.status),
      uploadedAt: typeof document.uploaded_at === "string" ? document.uploaded_at : null,
      reviewedAt: typeof document.reviewed_at === "string" ? document.reviewed_at : null,
      reviewReason: typeof document.review_reason === "string" ? document.review_reason : null,
    }),
  );

  const mappedContacts = (links ?? []).flatMap((link) => {
    const contact = contactsById.get(String(link.contact_id));
    if (!contact) return [];
    return [Object.freeze({
      contactId: String(link.contact_id),
      fullName: String(contact.full_name),
      email: typeof contact.email === "string" ? contact.email : null,
      phone: typeof contact.phone === "string" ? contact.phone : null,
      relationship: String(link.relationship),
      isLegalResponsible: Boolean(link.is_legal_responsible),
      isActive: contact.contact_status === "active",
      isFinancialResponsible: Boolean(link.is_financial_responsible),
      isPrimary: Boolean(link.is_primary),
    })];
  });

  return Object.freeze({
    enrollment: mapSummary(row as Record<string, unknown>),
    documents: Object.freeze(mappedDocuments),
    contacts: Object.freeze(mappedContacts),
  });
}

export async function confirmSchoolEnrollment(
  schoolSlug: string,
  input: {
    enrollmentId: string;
    classId?: string | null;
    startsOn?: string | null;
  },
): Promise<string> {
  const membership = await requireEnrollmentManager(schoolSlug);

  if (input.startsOn && !/^\d{4}-\d{2}-\d{2}$/.test(input.startsOn)) {
    throw new SchoolEnrollmentServiceError(
      "A data de início deve usar o formato AAAA-MM-DD.",
      400,
      "invalid_start_date",
    );
  }

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("confirm_school_enrollment", {
    p_school_id: membership.schoolId,
    p_enrollment_id: input.enrollmentId,
    p_class_id: input.classId ?? null,
    p_starts_on: input.startsOn ?? null,
  });

  if (error || typeof data !== "string") {
    throw new SchoolEnrollmentServiceError(
      "Não foi possível confirmar a matrícula. Verifique os documentos, o responsável, a turma e a capacidade.",
      409,
      "enrollment_confirmation_failed",
    );
  }

  return data;
}

export const ENROLLMENT_DOCUMENT_TYPES = [
  "birth_certificate",
  "identity_document",
  "proof_of_address",
  "health_record",
  "enrollment_form",
  "student_photo",
  "transfer_record",
  "other",
] as const;

export type EnrollmentDocumentType = typeof ENROLLMENT_DOCUMENT_TYPES[number];

export type EnrollmentDocumentPolicy = Readonly<{
  configured: boolean;
  requiredDocumentTypes: readonly EnrollmentDocumentType[];
}>;

function isEnrollmentDocumentType(value: unknown): value is EnrollmentDocumentType {
  return typeof value === "string" &&
    (ENROLLMENT_DOCUMENT_TYPES as readonly string[]).includes(value);
}

/** Direcao and Secretaria may read the policy; only Direcao may change it. */
export async function getSchoolEnrollmentDocumentPolicy(
  schoolSlug: string,
): Promise<EnrollmentDocumentPolicy> {
  const membership = await requireEnrollmentManager(schoolSlug);
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("school_settings")
    .select("setting_value")
    .eq("school_id", membership.schoolId)
    .eq("setting_key", "enrollment.required_document_types")
    .maybeSingle();

  if (error) {
    throw new SchoolEnrollmentServiceError(
      "Não foi possível consultar a política documental da matrícula.",
      503,
      "enrollment_policy_query_failed",
    );
  }

  if (!data) {
    return Object.freeze({ configured: false, requiredDocumentTypes: Object.freeze([]) });
  }

  const value: unknown = data.setting_value;
  if (!Array.isArray(value) || value.some((item) => !isEnrollmentDocumentType(item))) {
    throw new SchoolEnrollmentServiceError(
      "A política documental cadastrada está inválida e precisa ser revisada pela Direção.",
      409,
      "invalid_enrollment_document_policy",
    );
  }

  return Object.freeze({
    configured: true,
    requiredDocumentTypes: Object.freeze([...new Set(value)] as EnrollmentDocumentType[]),
  });
}

export async function setSchoolEnrollmentDocumentPolicy(
  schoolSlug: string,
  requiredDocumentTypes: readonly string[],
): Promise<EnrollmentDocumentPolicy> {
  const membership = await getSchoolMembership(schoolSlug);
  if (!membership) {
    throw new SchoolEnrollmentServiceError(
      "Sessão ou vínculo escolar ativo não encontrado.",
      401,
      "unauthorized",
    );
  }
  if (membership.role !== "school_admin") {
    throw new SchoolEnrollmentServiceError(
      "Somente a Direção pode configurar os documentos obrigatórios da matrícula.",
      403,
      "forbidden",
    );
  }

  if (!Array.isArray(requiredDocumentTypes) ||
      requiredDocumentTypes.some((value) => !isEnrollmentDocumentType(value)) ||
      new Set(requiredDocumentTypes).size !== requiredDocumentTypes.length) {
    throw new SchoolEnrollmentServiceError(
      "A lista contém tipos documentais inválidos ou repetidos.",
      400,
      "invalid_enrollment_document_types",
    );
  }

  const selected = Object.freeze([...requiredDocumentTypes]) as readonly EnrollmentDocumentType[];
  const supabase = await createClient();
  const { error } = await supabase
    .from("school_settings")
    .upsert({
      school_id: membership.schoolId,
      setting_key: "enrollment.required_document_types",
      setting_value: selected,
      is_visible_to_members: false,
      updated_by: membership.userId,
    }, { onConflict: "school_id,setting_key" });

  if (error) {
    throw new SchoolEnrollmentServiceError(
      "Não foi possível salvar a política documental da matrícula.",
      503,
      "enrollment_policy_save_failed",
    );
  }

  return Object.freeze({ configured: true, requiredDocumentTypes: selected });
}
