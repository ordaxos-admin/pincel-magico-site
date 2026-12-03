import "server-only";

import { createClient } from "./server";
import { getSchoolMembership } from "./school-access";

export class SchoolAttendanceError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(message: string, status = 400, code = "school_attendance_error") {
    super(message);
    this.name = "SchoolAttendanceError";
    this.status = status;
    this.code = code;
  }
}

export type SchoolAttendanceClassOption = Readonly<{
  id: string;
  name: string;
  section: string;
  shift: string;
  room: string | null;
  academicYearId: string;
  academicYearLabel: string;
  educationStageId: string;
  educationStageName: string;
}>;

export type SchoolAttendanceTerm = Readonly<{
  id: string;
  label: string;
  termType: string;
  startsOn: string;
  endsOn: string;
}>;

export type SchoolAttendanceSubject = Readonly<{
  id: string;
  subjectId: string;
  name: string;
  teacherStaffId: string | null;
  weeklyMinutes: number | null;
}>;

export type SchoolAttendanceStaff = Readonly<{
  id: string;
  jobTitle: string;
  employeeCode: string | null;
  assignmentRole: string;
}>;

export type SchoolAttendanceRosterStudent = Readonly<{
  studentId: string;
  fullName: string;
  registrationNumber: string | null;
  placementStartsOn: string;
  placementEndsOn: string | null;
}>;

export type SchoolAttendanceSessionRecord = Readonly<{
  studentId: string;
  status: "present" | "absent" | "excused_absence" | "late";
  minutesPresent: number;
  justification: string | null;
  correctedAt: string | null;
  correctionReason: string | null;
}>;

export type SchoolAttendanceSession = Readonly<{
  id: string;
  classSubjectId: string;
  teacherStaffId: string;
  academicTermId: string;
  startsAt: string;
  endsAt: string;
  status: string;
  records: readonly SchoolAttendanceSessionRecord[];
}>;

export type SchoolAttendanceWorkspace = Readonly<{
  classInfo: SchoolAttendanceClassOption;
  academicTerms: readonly SchoolAttendanceTerm[];
  subjects: readonly SchoolAttendanceSubject[];
  staff: readonly SchoolAttendanceStaff[];
  roster: readonly SchoolAttendanceRosterStudent[];
  sessions: readonly SchoolAttendanceSession[];
}>;

export type SchoolAttendanceRowInput = Readonly<{
  studentId: string;
  status: "present" | "absent" | "excused_absence" | "late";
  minutesPresent: number;
  justification?: string | null;
  correctionReason?: string | null;
}>;

export type SchoolAttendanceSaveInput = Readonly<{
  classId: string;
  classSubjectId: string;
  teacherStaffId?: string | null;
  academicTermId: string;
  sessionDate: string;
  startsAt: string;
  endsAt: string;
  records: readonly SchoolAttendanceRowInput[];
}>;

export type SchoolAttendanceSaveResult = Readonly<{
  lessonSessionId: string;
  inserted: number;
  corrected: number;
  unchanged: number;
  rosterCount: number;
}>;

type JsonRecord = Record<string, unknown>;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

function isRecord(value: unknown): value is JsonRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function records(value: unknown): JsonRecord[] {
  return Array.isArray(value) ? value.filter(isRecord) : [];
}

function text(value: unknown): string {
  return typeof value === "string" ? value : "";
}

function nullableText(value: unknown): string | null {
  return typeof value === "string" && value ? value : null;
}

function number(value: unknown): number {
  const parsed = typeof value === "number" ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

function time(value: unknown): string {
  const raw = text(value);
  return raw.length >= 5 ? raw.slice(0,5) : raw;
}

function validDate(value: string): boolean {
  if (!ISO_DATE.test(value)) return false;
  const parsed = new Date(value + "T00:00:00.000Z");
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0,10) === value;
}

function mapRpcError(error: { message?: string; code?: string }): never {
  const code = error.code ?? "school_attendance_query_failed";
  const status = code === "42501" ? 403 : code === "P0002" ? 404 : 400;
  const safeMessage = code === "42501"
    ? "Seu perfil não tem permissão para consultar ou registrar esta chamada."
    : code === "P0002"
      ? "A turma ou o vínculo solicitado não está disponível."
      : "A operação de frequência foi recusada pelas regras acadêmicas da escola.";
  throw new SchoolAttendanceError(safeMessage,status,code);
}

async function requireAttendanceMembership(schoolSlug: string) {
  const membership = await getSchoolMembership(schoolSlug);
  if (!membership) {
    throw new SchoolAttendanceError("Sessão ou vínculo escolar ativo não encontrado.",401,"unauthorized");
  }
  if (!["school_admin","teacher","coordinator"].includes(membership.role)) {
    throw new SchoolAttendanceError("Somente Direção, Coordenação e Docência podem operar a chamada.",403,"forbidden");
  }
  return membership;
}

function mapClassOption(row: JsonRecord): SchoolAttendanceClassOption {
  return Object.freeze({
    id: text(row.id),
    name: text(row.name),
    section: text(row.section),
    shift: text(row.shift),
    room: nullableText(row.room),
    academicYearId: text(row.academicYearId),
    academicYearLabel: text(row.academicYearLabel),
    educationStageId: text(row.educationStageId),
    educationStageName: text(row.educationStageName),
  });
}

function mapWorkspace(value: unknown): SchoolAttendanceWorkspace {
  if (!isRecord(value) || !isRecord(value.class)) {
    throw new SchoolAttendanceError("A consulta de chamada retornou um formato inválido.",502,"invalid_attendance_workspace");
  }
  const classInfo = mapClassOption(value.class);
  const academicTerms = records(value.academicTerms).map((row) => Object.freeze({
    id: text(row.id),
    label: text(row.label),
    termType: text(row.termType),
    startsOn: text(row.startsOn),
    endsOn: text(row.endsOn),
  }));
  const subjects = records(value.subjects).map((row) => Object.freeze({
    id: text(row.id),
    subjectId: text(row.subjectId),
    name: text(row.name),
    teacherStaffId: nullableText(row.teacherStaffId),
    weeklyMinutes: row.weeklyMinutes === null || row.weeklyMinutes === undefined
      ? null : number(row.weeklyMinutes),
  }));
  const staff = records(value.staff).map((row) => Object.freeze({
    id: text(row.id),
    jobTitle: text(row.jobTitle),
    employeeCode: nullableText(row.employeeCode),
    assignmentRole: text(row.assignmentRole),
  }));
  const roster = records(value.roster).map((row) => Object.freeze({
    studentId: text(row.studentId),
    fullName: text(row.fullName),
    registrationNumber: nullableText(row.registrationNumber),
    placementStartsOn: text(row.placementStartsOn),
    placementEndsOn: nullableText(row.placementEndsOn),
  }));
  const sessions = records(value.sessions).map((row) => Object.freeze({
    id: text(row.id),
    classSubjectId: text(row.classSubjectId),
    teacherStaffId: text(row.teacherStaffId),
    academicTermId: text(row.academicTermId),
    startsAt: time(row.startsAt),
    endsAt: time(row.endsAt),
    status: text(row.status),
    records: Object.freeze(records(row.records).map((item) => Object.freeze({
      studentId: text(item.studentId),
      status: text(item.status) as SchoolAttendanceSessionRecord["status"],
      minutesPresent: number(item.minutesPresent),
      justification: nullableText(item.justification),
      correctedAt: nullableText(item.correctedAt),
      correctionReason: nullableText(item.correctionReason),
    }))),
  }));
  if (!classInfo.id || !UUID.test(classInfo.id)) {
    throw new SchoolAttendanceError("A turma retornada não possui um identificador válido.",502,"invalid_attendance_class");
  }
  return Object.freeze({
    classInfo,
    academicTerms: Object.freeze(academicTerms),
    subjects: Object.freeze(subjects),
    staff: Object.freeze(staff),
    roster: Object.freeze(roster),
    sessions: Object.freeze(sessions),
  });
}

export async function getSchoolAttendanceClassOptions(
  schoolSlug: string,
  sessionDate: string,
): Promise<readonly SchoolAttendanceClassOption[]> {
  if (!validDate(sessionDate)) {
    throw new SchoolAttendanceError("Informe uma data válida para a chamada.",400,"invalid_session_date");
  }
  const membership = await requireAttendanceMembership(schoolSlug);
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("get_school_attendance_class_options",{
    p_school_id: membership.schoolId,
    p_session_date: sessionDate,
  });
  if (error) mapRpcError(error);
  return Object.freeze(records(data).map(mapClassOption));
}

export async function getSchoolClassAttendanceWorkspace(
  schoolSlug: string,
  classId: string,
  sessionDate: string,
): Promise<SchoolAttendanceWorkspace> {
  if (!UUID.test(classId) || !validDate(sessionDate)) {
    throw new SchoolAttendanceError("Turma ou data da chamada inválida.",400,"invalid_attendance_request");
  }
  const membership = await requireAttendanceMembership(schoolSlug);
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("get_school_class_attendance_workspace",{
    p_school_id: membership.schoolId,
    p_class_id: classId,
    p_session_date: sessionDate,
  });
  if (error) mapRpcError(error);
  return mapWorkspace(data);
}

export async function saveSchoolClassAttendance(
  schoolSlug: string,
  input: SchoolAttendanceSaveInput,
): Promise<SchoolAttendanceSaveResult> {
  const membership = await requireAttendanceMembership(schoolSlug);
  if (!UUID.test(input.classId) || !UUID.test(input.classSubjectId) || !UUID.test(input.academicTermId) ||
      !validDate(input.sessionDate) || !/^\d{2}:\d{2}$/.test(input.startsAt) ||
      !/^\d{2}:\d{2}$/.test(input.endsAt) || input.records.length<1 || input.records.length>200) {
    throw new SchoolAttendanceError("Dados da chamada inválidos.",400,"invalid_attendance_input");
  }

  const workspace = await getSchoolClassAttendanceWorkspace(schoolSlug,input.classId,input.sessionDate);
  const subject = workspace.subjects.find((item) => item.id===input.classSubjectId);
  const term = workspace.academicTerms.find((item) => item.id===input.academicTermId);
  if (!subject || !term) {
    throw new SchoolAttendanceError("Disciplina ou período não pertence à turma/data selecionada.",400,"academic_scope_mismatch");
  }

  const teacher = membership.role==="school_admin"
    ? workspace.staff.find((item) => item.id===input.teacherStaffId)
    : workspace.staff[0];
  if (!teacher) {
    throw new SchoolAttendanceError("Nenhum profissional autorizado foi selecionado para esta chamada.",403,"teacher_assignment_required");
  }

  const supabase = await createClient();
  const { data,error } = await supabase.rpc("save_school_class_attendance",{
    p_school_id:membership.schoolId,
    p_class_id:input.classId,
    p_class_subject_id:input.classSubjectId,
    p_teacher_staff_id:teacher.id,
    p_academic_term_id:input.academicTermId,
    p_session_date:input.sessionDate,
    p_starts_at:input.startsAt,
    p_ends_at:input.endsAt,
    p_records:input.records.map((row) => ({
      student_id:row.studentId,
      status:row.status,
      minutes_present:row.minutesPresent,
      justification:row.justification ?? null,
      correction_reason:row.correctionReason ?? null,
    })),
  });
  if (error) mapRpcError(error);
  if (!isRecord(data) || !UUID.test(text(data.lesson_session_id))) {
    throw new SchoolAttendanceError("A confirmação da chamada retornou um recibo inválido.",502,"invalid_attendance_receipt");
  }
  return Object.freeze({
    lessonSessionId:text(data.lesson_session_id),
    inserted:number(data.inserted),
    corrected:number(data.corrected),
    unchanged:number(data.unchanged),
    rosterCount:number(data.roster_count),
  });
}
