import "server-only";

import { createClient } from "./server";
import { getSchoolMembership } from "./school-access";

export class SchoolStudentServiceError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(message: string, status = 400, code = "school_student_error") {
    super(message);
    this.name = "SchoolStudentServiceError";
    this.status = status;
    this.code = code;
  }
}

const STUDENT_STATUSES = new Set(["active","inactive","transferred","graduated","cancelled"]);
const MOVEMENT_REASONS = new Set([
  "reclassification","promotion","capacity_change","administrative_correction","other",
]);
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export type SchoolStudentRegistryEntry = Readonly<{
  id: string;
  registrationNumber: string | null;
  fullName: string;
  preferredName: string | null;
  birthDate: string | null;
  educationStageId: string | null;
  recordStatus: string;
  enrolledAt: string | null;
  leftAt: string | null;
  currentClass: Readonly<{
    id: string;
    name: string;
    section: string;
    shift: string;
    academicYearLabel: string;
  }> | null;
  primaryGuardianName: string | null;
}>;

export type SchoolStudentGuardian = Readonly<{
  id: string;
  contactId: string;
  fullName: string;
  email: string | null;
  phone: string | null;
  relationship: string;
  isLegalResponsible: boolean;
  isFinancialResponsible: boolean;
  authorizedPickup: boolean;
  canViewAcademic: boolean;
  canViewFinance: boolean;
  isPrimary: boolean;
  status: string;
}>;

export type SchoolStudentDocument = Readonly<{
  id: string;
  documentType: string;
  originalFileName: string;
  status: string;
  uploadedAt: string | null;
  reviewedAt: string | null;
  reviewReason: string | null;
}>;

export type SchoolStudentClassHistory = Readonly<{
  id: string;
  classId: string;
  className: string;
  section: string;
  shift: string;
  academicYearLabel: string;
  startsOn: string;
  endsOn: string | null;
  status: string;
  startedBy: string | null;
  endedBy: string | null;
  changeReason: string | null;
  endReason: string | null;
}>;

export type SchoolStudentDetail = Readonly<{
  student: SchoolStudentRegistryEntry;
  guardians: readonly SchoolStudentGuardian[];
  documents: readonly SchoolStudentDocument[];
  classHistory: readonly SchoolStudentClassHistory[];
}>;

async function requireStudentManager(schoolSlug: string) {
  const membership = await getSchoolMembership(schoolSlug);
  if (!membership) {
    throw new SchoolStudentServiceError(
      "Sessão ou vínculo escolar ativo não encontrado.",
      401,
      "unauthorized",
    );
  }
  if (membership.role !== "school_admin" && membership.role !== "secretary") {
    throw new SchoolStudentServiceError(
      "Somente Direção e Secretaria podem consultar e movimentar o cadastro escolar dos estudantes.",
      403,
      "forbidden",
    );
  }
  return membership;
}

function dateValue(value: unknown): string | null {
  if (typeof value !== "string") return null;
  return value;
}

function mapStudent(
  row: Record<string, unknown>,
  currentClass: SchoolStudentRegistryEntry["currentClass"],
  primaryGuardianName: string | null,
): SchoolStudentRegistryEntry {
  return Object.freeze({
    id: String(row.id),
    registrationNumber: typeof row.registration_number === "string" ? row.registration_number : null,
    fullName: String(row.full_name),
    preferredName: typeof row.preferred_name === "string" ? row.preferred_name : null,
    birthDate: dateValue(row.birth_date),
    educationStageId: typeof row.education_stage_id === "string" ? row.education_stage_id : null,
    recordStatus: String(row.record_status),
    enrolledAt: dateValue(row.enrolled_at),
    leftAt: dateValue(row.left_at),
    currentClass,
    primaryGuardianName,
  });
}

export async function listSchoolStudents(
  schoolSlug: string,
  requestedStatus = "active",
): Promise<readonly SchoolStudentRegistryEntry[]> {
  const membership = await requireStudentManager(schoolSlug);
  if (requestedStatus !== "all" && !STUDENT_STATUSES.has(requestedStatus)) {
    throw new SchoolStudentServiceError("Filtro de situação do estudante inválido.", 400, "invalid_student_status");
  }

  const supabase = await createClient();
  let studentQuery = supabase
    .from("students")
    .select("id, registration_number, full_name, preferred_name, birth_date, education_stage_id, record_status, enrolled_at, left_at")
    .eq("school_id", membership.schoolId)
    .order("full_name", { ascending: true })
    .limit(200);

  if (requestedStatus !== "all") {
    studentQuery = studentQuery.eq("record_status", requestedStatus);
  }

  const { data: students, error: studentsError } = await studentQuery;
  if (studentsError) {
    throw new SchoolStudentServiceError("Não foi possível carregar o cadastro de estudantes.", 503, "student_registry_query_failed");
  }
  if (!students?.length) return Object.freeze([]);

  const studentIds = students.map((student) => String(student.id));
  const [
    { data: placements, error: placementsError },
    { data: guardianLinks, error: guardianLinksError },
  ] = await Promise.all([
    supabase
      .from("student_class_enrollments")
      .select("id, student_id, class_id, starts_on, ends_on, status")
      .eq("school_id", membership.schoolId)
      .in("student_id", studentIds)
      .eq("status", "active")
      .is("ends_on", null),
    supabase
      .from("student_guardians")
      .select("student_id, contact_id, is_primary")
      .eq("school_id", membership.schoolId)
      .in("student_id", studentIds)
      .eq("status", "active")
      .eq("is_primary", true),
  ]);

  if (placementsError || guardianLinksError) {
    throw new SchoolStudentServiceError("Não foi possível carregar turma e responsáveis dos estudantes.", 503, "student_registry_relations_failed");
  }

  const classIds = [...new Set((placements ?? []).map((item) => String(item.class_id)))];
  const contactIds = [...new Set((guardianLinks ?? []).map((item) => String(item.contact_id)))];
  const [
    { data: classes, error: classesError },
    { data: contacts, error: contactsError },
  ] = await Promise.all([
    classIds.length
      ? supabase
          .from("school_classes")
          .select("id, name, section, shift, academic_year_id")
          .eq("school_id", membership.schoolId)
          .in("id", classIds)
      : Promise.resolve({ data: [], error: null }),
    contactIds.length
      ? supabase
          .from("school_contacts")
          .select("id, full_name")
          .eq("school_id", membership.schoolId)
          .in("id", contactIds)
      : Promise.resolve({ data: [], error: null }),
  ]);

  if (classesError || contactsError) {
    throw new SchoolStudentServiceError("Não foi possível resolver os vínculos atuais dos estudantes.", 503, "student_registry_lookup_failed");
  }

  const yearIds = [...new Set((classes ?? []).map((item) => String(item.academic_year_id)))];
  const { data: years, error: yearsError } = yearIds.length
    ? await supabase
        .from("academic_years")
        .select("id, label")
        .eq("school_id", membership.schoolId)
        .in("id", yearIds)
    : { data: [], error: null };

  if (yearsError) {
    throw new SchoolStudentServiceError("Não foi possível resolver o ano letivo das turmas.", 503, "student_registry_year_lookup_failed");
  }

  const classById = new Map((classes ?? []).map((item) => [String(item.id), item]));
  const yearById = new Map((years ?? []).map((item) => [String(item.id), String(item.label)]));
  const placementByStudent = new Map((placements ?? []).map((item) => [String(item.student_id), item]));
  const contactById = new Map((contacts ?? []).map((item) => [String(item.id), String(item.full_name)]));
  const guardianByStudent = new Map(
    (guardianLinks ?? []).map((item) => [String(item.student_id), contactById.get(String(item.contact_id)) ?? null]),
  );

  return Object.freeze(students.map((row) => {
    const placement = placementByStudent.get(String(row.id));
    const classRow = placement ? classById.get(String(placement.class_id)) : null;
    const currentClass = classRow ? Object.freeze({
      id: String(classRow.id),
      name: String(classRow.name),
      section: String(classRow.section ?? ""),
      shift: String(classRow.shift),
      academicYearLabel: yearById.get(String(classRow.academic_year_id)) ?? "Ano não identificado",
    }) : null;

    return mapStudent(
      row as Record<string, unknown>,
      currentClass,
      guardianByStudent.get(String(row.id)) ?? null,
    );
  }));
}

export async function getSchoolStudentDetail(
  schoolSlug: string,
  studentId: string,
): Promise<SchoolStudentDetail> {
  const membership = await requireStudentManager(schoolSlug);
  if (!UUID_PATTERN.test(studentId)) {
    throw new SchoolStudentServiceError("Identificador do estudante inválido.", 400, "invalid_student_id");
  }

  const supabase = await createClient();
  const { data: student, error: studentError } = await supabase
    .from("students")
    .select("id, registration_number, full_name, preferred_name, birth_date, education_stage_id, record_status, enrolled_at, left_at")
    .eq("school_id", membership.schoolId)
    .eq("id", studentId)
    .maybeSingle();

  if (studentError || !student) {
    throw new SchoolStudentServiceError("Estudante não encontrado nesta escola.", 404, "student_not_found");
  }

  const [
    { data: guardianLinks, error: guardianError },
    { data: documents, error: documentsError },
    { data: placements, error: placementsError },
  ] = await Promise.all([
    supabase
      .from("student_guardians")
      .select("id, contact_id, relationship, is_legal_responsible, is_financial_responsible, authorized_pickup, can_view_academic, can_view_finance, is_primary, status")
      .eq("school_id", membership.schoolId)
      .eq("student_id", studentId)
      .order("is_primary", { ascending: false }),
    supabase
      .from("student_documents")
      .select("id, document_type, original_file_name, status, uploaded_at, reviewed_at, review_reason")
      .eq("school_id", membership.schoolId)
      .eq("student_id", studentId)
      .order("created_at", { ascending: true }),
    supabase
      .from("student_class_enrollments")
      .select("id, class_id, starts_on, ends_on, status, started_by, ended_by, previous_placement_id, change_reason, end_reason")
      .eq("school_id", membership.schoolId)
      .eq("student_id", studentId)
      .order("starts_on", { ascending: false }),
  ]);

  if (guardianError || documentsError || placementsError) {
    throw new SchoolStudentServiceError("Não foi possível carregar os relacionamentos do estudante.", 503, "student_detail_relations_failed");
  }

  const classIds = [...new Set((placements ?? []).map((item) => String(item.class_id)))];
  const contactIds = [...new Set((guardianLinks ?? []).map((item) => String(item.contact_id)))];
  const [
    { data: classes, error: classesError },
    { data: contacts, error: contactsError },
  ] = await Promise.all([
    classIds.length
      ? supabase
          .from("school_classes")
          .select("id, name, section, shift, academic_year_id")
          .eq("school_id", membership.schoolId)
          .in("id", classIds)
      : Promise.resolve({ data: [], error: null }),
    contactIds.length
      ? supabase
          .from("school_contacts")
          .select("id, full_name, email, phone")
          .eq("school_id", membership.schoolId)
          .in("id", contactIds)
      : Promise.resolve({ data: [], error: null }),
  ]);

  if (classesError || contactsError) {
    throw new SchoolStudentServiceError("Não foi possível resolver turma e responsáveis do estudante.", 503, "student_detail_lookup_failed");
  }

  const yearIds = [...new Set((classes ?? []).map((item) => String(item.academic_year_id)))];
  const { data: years, error: yearsError } = yearIds.length
    ? await supabase
        .from("academic_years")
        .select("id, label")
        .eq("school_id", membership.schoolId)
        .in("id", yearIds)
    : { data: [], error: null };

  if (yearsError) {
    throw new SchoolStudentServiceError("Não foi possível resolver o histórico letivo.", 503, "student_history_lookup_failed");
  }

  const classById = new Map((classes ?? []).map((item) => [String(item.id), item]));
  const yearById = new Map((years ?? []).map((item) => [String(item.id), String(item.label)]));
  const contactById = new Map((contacts ?? []).map((item) => [String(item.id), item]));

  const currentPlacement = (placements ?? []).find((item) => item.status === "active" && item.ends_on === null);
  const currentClassRow = currentPlacement ? classById.get(String(currentPlacement.class_id)) : null;
  const currentClass = currentClassRow ? Object.freeze({
    id: String(currentClassRow.id),
    name: String(currentClassRow.name),
    section: String(currentClassRow.section ?? ""),
    shift: String(currentClassRow.shift),
    academicYearLabel: yearById.get(String(currentClassRow.academic_year_id)) ?? "Ano não identificado",
  }) : null;

  const mappedGuardians = (guardianLinks ?? []).flatMap((link) => {
    const contact = contactById.get(String(link.contact_id));
    if (!contact) return [];
    return [Object.freeze({
      id: String(link.id),
      contactId: String(link.contact_id),
      fullName: String(contact.full_name),
      email: typeof contact.email === "string" ? contact.email : null,
      phone: typeof contact.phone === "string" ? contact.phone : null,
      relationship: String(link.relationship),
      isLegalResponsible: Boolean(link.is_legal_responsible),
      isFinancialResponsible: Boolean(link.is_financial_responsible),
      authorizedPickup: Boolean(link.authorized_pickup),
      canViewAcademic: Boolean(link.can_view_academic),
      canViewFinance: Boolean(link.can_view_finance),
      isPrimary: Boolean(link.is_primary),
      status: String(link.status),
    })];
  });

  const mappedDocuments = (documents ?? []).map((item) => Object.freeze({
    id: String(item.id),
    documentType: String(item.document_type),
    originalFileName: String(item.original_file_name),
    status: String(item.status),
    uploadedAt: dateValue(item.uploaded_at),
    reviewedAt: dateValue(item.reviewed_at),
    reviewReason: typeof item.review_reason === "string" ? item.review_reason : null,
  }));

  const mappedHistory = (placements ?? []).map((item) => {
    const classRow = classById.get(String(item.class_id));
    return Object.freeze({
      id: String(item.id),
      classId: String(item.class_id),
      className: classRow ? String(classRow.name) : "Turma não localizada",
      section: classRow ? String(classRow.section ?? "") : "",
      shift: classRow ? String(classRow.shift) : "",
      academicYearLabel: classRow ? yearById.get(String(classRow.academic_year_id)) ?? "Ano não identificado" : "Ano não identificado",
      startsOn: String(item.starts_on),
      endsOn: dateValue(item.ends_on),
      status: String(item.status),
      startedBy: typeof item.started_by === "string" ? item.started_by : null,
      endedBy: typeof item.ended_by === "string" ? item.ended_by : null,
      changeReason: typeof item.change_reason === "string" ? item.change_reason : null,
      endReason: typeof item.end_reason === "string" ? item.end_reason : null,
    });
  });

  return Object.freeze({
    student: mapStudent(student as Record<string, unknown>, currentClass, mappedGuardians.find((item) => item.isPrimary)?.fullName ?? null),
    guardians: Object.freeze(mappedGuardians),
    documents: Object.freeze(mappedDocuments),
    classHistory: Object.freeze(mappedHistory),
  });
}

export async function transferSchoolStudentClass(
  schoolSlug: string,
  input: {
    studentId: string;
    targetClassId: string;
    effectiveOn: string;
    reason: string;
  },
): Promise<string> {
  const membership = await requireStudentManager(schoolSlug);
  if (!UUID_PATTERN.test(input.studentId) || !UUID_PATTERN.test(input.targetClassId)) {
    throw new SchoolStudentServiceError("Identificador de estudante ou turma inválido.", 400, "invalid_class_transfer_reference");
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.effectiveOn)) {
    throw new SchoolStudentServiceError("Informe uma data válida para a movimentação.", 400, "invalid_transfer_date");
  }
  const date = new Date(`${input.effectiveOn}T00:00:00.000Z`);
  if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0,10) !== input.effectiveOn) {
    throw new SchoolStudentServiceError("Informe uma data válida para a movimentação.", 400, "invalid_transfer_date");
  }
  if (!MOVEMENT_REASONS.has(input.reason)) {
    throw new SchoolStudentServiceError("Selecione um motivo válido para a movimentação.", 400, "invalid_transfer_reason");
  }

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("transfer_school_student_class", {
    p_school_id: membership.schoolId,
    p_student_id: input.studentId,
    p_target_class_id: input.targetClassId,
    p_effective_on: input.effectiveOn,
    p_reason: input.reason,
  });

  if (error || typeof data !== "string") {
    const code = error?.code;
    if (code === "42501") {
      throw new SchoolStudentServiceError("Seu perfil não tem permissão para movimentar estudantes.", 403, "forbidden");
    }
    if (code === "P0002") {
      throw new SchoolStudentServiceError("Estudante não encontrado nesta escola.", 404, "student_not_found");
    }
    if (code === "23503" || code === "23514" || code === "22023" || code === "55000" || code === "40001") {
      throw new SchoolStudentServiceError(error?.message ?? "A movimentação não atende às regras acadêmicas.", 409, "student_transfer_conflict");
    }
    throw new SchoolStudentServiceError("Não foi possível movimentar o estudante.", 503, "student_transfer_failed");
  }

  return data;
}


export type SchoolStudentClassOption = Readonly<{
  id: string;
  name: string;
  section: string;
  shift: string;
  room: string | null;
  academicYearLabel: string;
  educationStageName: string;
  capacity: number | null;
  occupied: number;
  availableSpots: number | null;
  full: boolean;
}>;

function isIsoCalendarDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0,10) === value;
}

export async function listSchoolStudentTransferClasses(
  schoolSlug: string,
  studentId: string,
  effectiveOn: string,
): Promise<readonly SchoolStudentClassOption[]> {
  const membership = await requireStudentManager(schoolSlug);
  if (!UUID_PATTERN.test(studentId)) {
    throw new SchoolStudentServiceError("Identificador do estudante inválido.", 400, "invalid_student_id");
  }
  if (!isIsoCalendarDate(effectiveOn)) {
    throw new SchoolStudentServiceError("Data de movimentação inválida.", 400, "invalid_transfer_date");
  }

  const supabase = await createClient();
  const { data: student, error: studentError } = await supabase
    .from("students")
    .select("id, record_status")
    .eq("school_id", membership.schoolId)
    .eq("id", studentId)
    .maybeSingle();

  if (studentError || !student) {
    throw new SchoolStudentServiceError("Estudante não encontrado nesta escola.", 404, "student_not_found");
  }
  if (student.record_status !== "active") {
    return Object.freeze([]);
  }

  const { data: classes, error: classesError } = await supabase
    .from("school_classes")
    .select("id, name, section, shift, room, capacity, academic_year_id, education_stage_id")
    .eq("school_id", membership.schoolId)
    .eq("status", "active")
    .order("name", { ascending: true })
    .order("section", { ascending: true });

  if (classesError) {
    throw new SchoolStudentServiceError("Não foi possível carregar turmas para movimentação.", 503, "student_transfer_classes_failed");
  }
  if (!classes?.length) return Object.freeze([]);

  const yearIds = [...new Set(classes.map((item) => String(item.academic_year_id)))];
  const stageIds = [...new Set(classes.map((item) => String(item.education_stage_id)))];
  const [
    { data: years, error: yearsError },
    { data: stages, error: stagesError },
  ] = await Promise.all([
    supabase
      .from("academic_years")
      .select("id, label, starts_on, ends_on, status")
      .eq("school_id", membership.schoolId)
      .in("id", yearIds)
      .eq("status", "open"),
    supabase
      .from("education_stages")
      .select("id, name, is_active, approved_at")
      .eq("school_id", membership.schoolId)
      .in("id", stageIds)
      .eq("is_active", true)
      .not("approved_at", "is", null),
  ]);

  if (yearsError || stagesError) {
    throw new SchoolStudentServiceError("Não foi possível validar ano letivo e etapas das turmas.", 503, "student_transfer_configuration_failed");
  }

  const yearsById = new Map(
    (years ?? [])
      .filter((item) => String(item.starts_on) <= effectiveOn && String(item.ends_on) >= effectiveOn)
      .map((item) => [String(item.id), item]),
  );
  const stagesById = new Map((stages ?? []).map((item) => [String(item.id), String(item.name)]));
  const validClasses = classes.filter((item) =>
    yearsById.has(String(item.academic_year_id)) &&
    stagesById.has(String(item.education_stage_id)),
  );
  const validClassIds = validClasses.map((item) => String(item.id));

  const { data: placements, error: placementsError } = validClassIds.length
    ? await supabase
        .from("student_class_enrollments")
        .select("class_id, student_id")
        .eq("school_id", membership.schoolId)
        .eq("status", "active")
        .in("class_id", validClassIds)
        .lte("starts_on", effectiveOn)
        .or(`ends_on.is.null,ends_on.gte.${effectiveOn}`)
    : { data: [], error: null };

  if (placementsError) {
    throw new SchoolStudentServiceError("Não foi possível calcular as vagas para a movimentação.", 503, "student_transfer_capacity_failed");
  }

  const occupiedByClass = new Map<string, number>();
  for (const placement of placements ?? []) {
    if (String(placement.student_id) === studentId) continue;
    const classId = String(placement.class_id);
    occupiedByClass.set(classId, (occupiedByClass.get(classId) ?? 0) + 1);
  }

  return Object.freeze(validClasses.map((item) => {
    const capacity = typeof item.capacity === "number" ? item.capacity : null;
    const occupied = occupiedByClass.get(String(item.id)) ?? 0;
    return Object.freeze({
      id: String(item.id),
      name: String(item.name),
      section: String(item.section ?? ""),
      shift: String(item.shift),
      room: typeof item.room === "string" ? item.room : null,
      academicYearLabel: String(yearsById.get(String(item.academic_year_id))?.label ?? ""),
      educationStageName: stagesById.get(String(item.education_stage_id)) ?? "",
      capacity,
      occupied,
      availableSpots: capacity === null ? null : Math.max(0, capacity - occupied),
      full: capacity !== null && occupied >= capacity,
    });
  }));
}

export async function getSchoolStudentDocumentSignedUrl(
  schoolSlug: string,
  studentId: string,
  documentId: string,
): Promise<string> {
  const membership = await requireStudentManager(schoolSlug);
  if (!UUID_PATTERN.test(studentId) || !UUID_PATTERN.test(documentId)) {
    throw new SchoolStudentServiceError("Identificador de estudante ou documento inválido.", 400, "invalid_student_document_id");
  }

  const supabase = await createClient();
  const { data: document, error } = await supabase
    .from("student_documents")
    .select("id, storage_bucket, storage_object_key, status")
    .eq("school_id", membership.schoolId)
    .eq("student_id", studentId)
    .eq("id", documentId)
    .maybeSingle();

  if (error || !document) {
    throw new SchoolStudentServiceError("Documento não encontrado nesta ficha.", 404, "student_document_not_found");
  }
  if (document.storage_bucket !== "school-private-documents" ||
      typeof document.storage_object_key !== "string" ||
      !document.storage_object_key) {
    throw new SchoolStudentServiceError("Documento sem referência válida ao armazenamento privado.", 409, "invalid_private_document_reference");
  }
  if (document.status === "pending_upload") {
    throw new SchoolStudentServiceError("O arquivo ainda não foi recebido no armazenamento privado.", 409, "document_not_uploaded");
  }

  const { data: signed, error: signedError } = await supabase.storage
    .from("school-private-documents")
    .createSignedUrl(document.storage_object_key, 60);

  if (signedError || !signed?.signedUrl) {
    throw new SchoolStudentServiceError("Não foi possível abrir o arquivo privado.", 503, "private_document_unavailable");
  }
  return signed.signedUrl;
}

