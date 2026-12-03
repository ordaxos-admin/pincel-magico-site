import "server-only";

import { createClient } from "./server";
import { getSchoolMembership } from "./school-access";

export class SchoolAcademicSetupError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(message: string, status = 400, code = "school_academic_setup_error") {
    super(message);
    this.name = "SchoolAcademicSetupError";
    this.status = status;
    this.code = code;
  }
}

export type SchoolEducationStage = Readonly<{
  id: string;
  code: string;
  name: string;
  educationLevel: string;
  evaluationMode: string;
  sequenceOrder: number;
  isActive: boolean;
  approvedBy: string | null;
  approvedAt: string | null;
}>;

export type SchoolAcademicYear = Readonly<{
  id: string;
  label: string;
  startsOn: string;
  endsOn: string;
  status: string;
}>;

export type SchoolAcademicTerm = Readonly<{
  id: string;
  academicYearId: string;
  label: string;
  termType: string;
  sequenceOrder: number;
  startsOn: string;
  endsOn: string;
  status: string;
}>;

export type SchoolClassSummary = Readonly<{
  id: string;
  academicYearId: string;
  educationStageId: string;
  name: string;
  section: string;
  shift: string;
  room: string | null;
  capacity: number | null;
  status: string;
}>;

export type SchoolAcademicSetup = Readonly<{
  stages: readonly SchoolEducationStage[];
  academicYears: readonly SchoolAcademicYear[];
  academicTerms: readonly SchoolAcademicTerm[];
  classes: readonly SchoolClassSummary[];
}>;

const SHIFTS = new Set(["morning", "afternoon", "evening", "full_time", "custom"]);
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

async function requireSchoolAdmin(schoolSlug: string) {
  const membership = await getSchoolMembership(schoolSlug);
  if (!membership) {
    throw new SchoolAcademicSetupError(
      "Sessão ou vínculo escolar ativo não encontrado.",
      401,
      "unauthorized",
    );
  }
  if (membership.role !== "school_admin") {
    throw new SchoolAcademicSetupError(
      "Somente a Direção pode configurar etapas, anos letivos e turmas.",
      403,
      "forbidden",
    );
  }
  return membership;
}

function validIsoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

function mapStage(row: Record<string, unknown>): SchoolEducationStage {
  return Object.freeze({
    id: String(row.id),
    code: String(row.code),
    name: String(row.name),
    educationLevel: String(row.education_level),
    evaluationMode: String(row.evaluation_mode),
    sequenceOrder: Number(row.sequence_order),
    isActive: Boolean(row.is_active),
    approvedBy: typeof row.approved_by === "string" ? row.approved_by : null,
    approvedAt: typeof row.approved_at === "string" ? row.approved_at : null,
  });
}

function mapYear(row: Record<string, unknown>): SchoolAcademicYear {
  return Object.freeze({
    id: String(row.id),
    label: String(row.label),
    startsOn: String(row.starts_on),
    endsOn: String(row.ends_on),
    status: String(row.status),
  });
}

function mapTerm(row: Record<string, unknown>): SchoolAcademicTerm {
  return Object.freeze({
    id: String(row.id),
    academicYearId: String(row.academic_year_id),
    label: String(row.label),
    termType: String(row.term_type),
    sequenceOrder: Number(row.sequence_order),
    startsOn: String(row.starts_on),
    endsOn: String(row.ends_on),
    status: String(row.status),
  });
}

function mapClass(row: Record<string, unknown>): SchoolClassSummary {
  return Object.freeze({
    id: String(row.id),
    academicYearId: String(row.academic_year_id),
    educationStageId: String(row.education_stage_id),
    name: String(row.name),
    section: String(row.section ?? ""),
    shift: String(row.shift),
    room: typeof row.room === "string" ? row.room : null,
    capacity: typeof row.capacity === "number" ? row.capacity : null,
    status: String(row.status),
  });
}

export async function getSchoolAcademicSetup(
  schoolSlug: string,
): Promise<SchoolAcademicSetup> {
  const membership = await requireSchoolAdmin(schoolSlug);
  const supabase = await createClient();

  const [
    { data: stages, error: stagesError },
    { data: years, error: yearsError },
    { data: terms, error: termsError },
    { data: classes, error: classesError },
  ] = await Promise.all([
    supabase
      .from("education_stages")
      .select("id, code, name, education_level, evaluation_mode, sequence_order, is_active, approved_by, approved_at")
      .eq("school_id", membership.schoolId)
      .order("sequence_order", { ascending: true }),
    supabase
      .from("academic_years")
      .select("id, label, starts_on, ends_on, status")
      .eq("school_id", membership.schoolId)
      .order("starts_on", { ascending: false }),
    supabase
      .from("academic_terms")
      .select("id, academic_year_id, label, term_type, sequence_order, starts_on, ends_on, status")
      .eq("school_id", membership.schoolId)
      .order("academic_year_id", { ascending: false })
      .order("sequence_order", { ascending: true }),
    supabase
      .from("school_classes")
      .select("id, academic_year_id, education_stage_id, name, section, shift, room, capacity, status")
      .eq("school_id", membership.schoolId)
      .order("name", { ascending: true }),
  ]);

  if (stagesError || yearsError || termsError || classesError) {
    throw new SchoolAcademicSetupError(
      "Não foi possível carregar a configuração acadêmica da escola.",
      503,
      "academic_setup_query_failed",
    );
  }

  return Object.freeze({
    stages: Object.freeze((stages ?? []).map((row) => mapStage(row as Record<string, unknown>))),
    academicYears: Object.freeze((years ?? []).map((row) => mapYear(row as Record<string, unknown>))),
    academicTerms: Object.freeze((terms ?? []).map((row) => mapTerm(row as Record<string, unknown>))),
    classes: Object.freeze((classes ?? []).map((row) => mapClass(row as Record<string, unknown>))),
  });
}

export async function approveSchoolEducationStage(
  schoolSlug: string,
  stageId: string,
): Promise<SchoolEducationStage> {
  const membership = await requireSchoolAdmin(schoolSlug);
  if (!UUID_PATTERN.test(stageId)) {
    throw new SchoolAcademicSetupError("Identificador de etapa inválido.", 400, "invalid_stage_id");
  }

  const supabase = await createClient();
  const { data: current, error: lookupError } = await supabase
    .from("education_stages")
    .select("id, code, name, education_level, evaluation_mode, sequence_order, is_active, approved_by, approved_at, evaluation_policy")
    .eq("school_id", membership.schoolId)
    .eq("id", stageId)
    .maybeSingle();

  if (lookupError || !current) {
    throw new SchoolAcademicSetupError("Etapa não encontrada nesta escola.", 404, "stage_not_found");
  }

  if (current.is_active && current.approved_by && current.approved_at) {
    return mapStage(current as Record<string, unknown>);
  }

  const policy = current.evaluation_policy && typeof current.evaluation_policy === "object" &&
      !Array.isArray(current.evaluation_policy)
    ? current.evaluation_policy as Record<string, unknown>
    : {};

  const { data, error } = await supabase
    .from("education_stages")
    .update({
      is_active: true,
      approved_by: membership.userId,
      approved_at: new Date().toISOString(),
      evaluation_policy: { ...policy, requires_school_approval: false },
    })
    .eq("school_id", membership.schoolId)
    .eq("id", stageId)
    .is("approved_by", null)
    .is("approved_at", null)
    .select("id, code, name, education_level, evaluation_mode, sequence_order, is_active, approved_by, approved_at")
    .maybeSingle();

  if (error) {
    throw new SchoolAcademicSetupError(
      "Não foi possível aprovar esta etapa.",
      503,
      "stage_approval_failed",
    );
  }
  if (!data) {
    throw new SchoolAcademicSetupError(
      "A etapa foi alterada por outra sessão. Atualize a configuração.",
      409,
      "stage_approval_conflict",
    );
  }

  return mapStage(data as Record<string, unknown>);
}

export async function createSchoolAcademicYear(
  schoolSlug: string,
  input: { label: string; startsOn: string; endsOn: string },
): Promise<SchoolAcademicYear> {
  const membership = await requireSchoolAdmin(schoolSlug);
  const label = input.label.trim();

  if (label.length < 2 || label.length > 40) {
    throw new SchoolAcademicSetupError("O nome do ano letivo deve ter entre 2 e 40 caracteres.");
  }
  if (!validIsoDate(input.startsOn) || !validIsoDate(input.endsOn) || input.endsOn < input.startsOn) {
    throw new SchoolAcademicSetupError("Informe datas válidas e um término igual ou posterior ao início.");
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("academic_years")
    .insert({
      school_id: membership.schoolId,
      label,
      starts_on: input.startsOn,
      ends_on: input.endsOn,
      status: "planned",
    })
    .select("id, label, starts_on, ends_on, status")
    .single();

  if (error) {
    if (error.code === "23505") {
      throw new SchoolAcademicSetupError("Já existe um ano letivo com esse nome.", 409, "duplicate_academic_year");
    }
    throw new SchoolAcademicSetupError("Não foi possível cadastrar o ano letivo.", 503, "academic_year_create_failed");
  }

  return mapYear(data as Record<string, unknown>);
}

export async function createSchoolClass(
  schoolSlug: string,
  input: {
    academicYearId: string;
    educationStageId: string;
    name: string;
    section?: string;
    shift: string;
    room?: string | null;
    capacity?: number | null;
  },
): Promise<SchoolClassSummary> {
  const membership = await requireSchoolAdmin(schoolSlug);
  if (!UUID_PATTERN.test(input.academicYearId) || !UUID_PATTERN.test(input.educationStageId)) {
    throw new SchoolAcademicSetupError("Ano letivo ou etapa inválida.", 400, "invalid_class_reference");
  }

  const name = input.name.trim();
  const section = input.section?.trim() ?? "";
  const room = input.room?.trim() || null;
  const capacity = input.capacity ?? null;

  if (name.length < 2 || name.length > 80 || section.length > 30 || (room && room.length > 40)) {
    throw new SchoolAcademicSetupError("Revise nome, seção e sala da turma.", 400, "invalid_class_fields");
  }
  if (!SHIFTS.has(input.shift)) {
    throw new SchoolAcademicSetupError("Turno da turma inválido.", 400, "invalid_class_shift");
  }
  if (capacity !== null && (!Number.isInteger(capacity) || capacity < 1 || capacity > 200)) {
    throw new SchoolAcademicSetupError("A capacidade deve ser um número entre 1 e 200.", 400, "invalid_class_capacity");
  }

  const supabase = await createClient();
  const [{ data: year, error: yearError }, { data: stage, error: stageError }] = await Promise.all([
    supabase
      .from("academic_years")
      .select("id, status")
      .eq("school_id", membership.schoolId)
      .eq("id", input.academicYearId)
      .maybeSingle(),
    supabase
      .from("education_stages")
      .select("id, is_active, approved_at")
      .eq("school_id", membership.schoolId)
      .eq("id", input.educationStageId)
      .maybeSingle(),
  ]);

  if (yearError || !year || !["planned", "open"].includes(year.status)) {
    throw new SchoolAcademicSetupError("O ano letivo não existe ou não aceita novas turmas.", 409, "academic_year_unavailable");
  }
  if (stageError || !stage || !stage.is_active || !stage.approved_at) {
    throw new SchoolAcademicSetupError("A Direção deve aprovar a etapa antes de criar turmas.", 409, "education_stage_not_approved");
  }

  const { data, error } = await supabase
    .from("school_classes")
    .insert({
      school_id: membership.schoolId,
      academic_year_id: input.academicYearId,
      education_stage_id: input.educationStageId,
      name,
      section,
      shift: input.shift,
      room,
      capacity,
      status: "active",
    })
    .select("id, academic_year_id, education_stage_id, name, section, shift, room, capacity, status")
    .single();

  if (error) {
    if (error.code === "23505") {
      throw new SchoolAcademicSetupError("Já existe uma turma com esse nome e seção neste ano letivo.", 409, "duplicate_school_class");
    }
    if (error.code === "23514") {
      throw new SchoolAcademicSetupError("A etapa precisa estar aprovada antes de ativar uma turma.", 409, "education_stage_not_approved");
    }
    throw new SchoolAcademicSetupError("Não foi possível cadastrar a turma.", 503, "school_class_create_failed");
  }

  return mapClass(data as Record<string, unknown>);
}

const ACADEMIC_TERM_TYPES = new Set(["bimester","trimester","semester","annual","custom"]);

export async function createSchoolAcademicTerm(
  schoolSlug: string,
  input: {
    academicYearId: string;
    label: string;
    termType: string;
    startsOn: string;
    endsOn: string;
  },
): Promise<SchoolAcademicTerm> {
  const membership = await requireSchoolAdmin(schoolSlug);
  if (!UUID_PATTERN.test(input.academicYearId)) {
    throw new SchoolAcademicSetupError("Ano letivo inválido.", 400, "invalid_academic_year_id");
  }
  const label = input.label.trim();
  if (label.length < 2 || label.length > 80) {
    throw new SchoolAcademicSetupError("O nome do período deve ter entre 2 e 80 caracteres.");
  }
  if (!ACADEMIC_TERM_TYPES.has(input.termType)) {
    throw new SchoolAcademicSetupError("Tipo de período acadêmico inválido.", 400, "invalid_academic_term_type");
  }
  if (!validIsoDate(input.startsOn) || !validIsoDate(input.endsOn) || input.endsOn < input.startsOn) {
    throw new SchoolAcademicSetupError("Informe datas válidas e um término igual ou posterior ao início.");
  }

  const supabase = await createClient();
  const { data: termId, error } = await supabase.rpc("create_school_academic_term", {
    p_school_id: membership.schoolId,
    p_academic_year_id: input.academicYearId,
    p_label: label,
    p_term_type: input.termType,
    p_starts_on: input.startsOn,
    p_ends_on: input.endsOn,
  });

  if (error || typeof termId !== "string") {
    if (error?.code === "42501") {
      throw new SchoolAcademicSetupError("Somente a Direção pode configurar o calendário.", 403, "forbidden");
    }
    if (error?.code === "23514" || error?.code === "22023") {
      throw new SchoolAcademicSetupError(
        error.message || "O período conflita com o calendário ou com outro período cadastrado.",
        409,
        "academic_term_conflict",
      );
    }
    throw new SchoolAcademicSetupError("Não foi possível cadastrar o período acadêmico.", 503, "academic_term_create_failed");
  }

  const { data, error: lookupError } = await supabase
    .from("academic_terms")
    .select("id, academic_year_id, label, term_type, sequence_order, starts_on, ends_on, status")
    .eq("school_id", membership.schoolId)
    .eq("academic_year_id", input.academicYearId)
    .eq("id", termId)
    .maybeSingle();

  if (lookupError || !data) {
    throw new SchoolAcademicSetupError("O período foi registrado, mas não pôde ser recarregado.", 503, "academic_term_reload_failed");
  }
  return mapTerm(data as Record<string, unknown>);
}

export async function openSchoolAcademicYear(
  schoolSlug: string,
  academicYearId: string,
): Promise<string> {
  const membership = await requireSchoolAdmin(schoolSlug);
  if (!UUID_PATTERN.test(academicYearId)) {
    throw new SchoolAcademicSetupError("Identificador de ano letivo inválido.", 400, "invalid_academic_year_id");
  }

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("open_school_academic_year", {
    p_school_id: membership.schoolId,
    p_academic_year_id: academicYearId,
  });

  if (error || typeof data !== "string") {
    if (error?.code === "42501") {
      throw new SchoolAcademicSetupError("Somente a Direção pode abrir o ano letivo.", 403, "forbidden");
    }
    if (error?.code === "23514") {
      throw new SchoolAcademicSetupError(
        error.message || "Configure os períodos acadêmicos válidos antes de abrir o ano.",
        409,
        "academic_year_not_ready",
      );
    }
    throw new SchoolAcademicSetupError("Não foi possível abrir o ano letivo.", 503, "academic_year_open_failed");
  }

  return data;
}