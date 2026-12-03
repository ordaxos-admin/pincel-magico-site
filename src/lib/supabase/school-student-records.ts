import "server-only";

import { createClient } from "./server";
import { getSchoolMembership } from "./school-access";
import { SchoolStudentServiceError } from "./school-students";

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const DEPARTURE_REASONS: Record<string, readonly string[]> = {
  transferred: ["external_transfer"],
  inactive: ["withdrawal", "administrative_inactivation", "other"],
  graduated: ["graduation"],
  cancelled: ["cancellation"],
};

async function requireStudentManager(schoolSlug: string) {
  const membership = await getSchoolMembership(schoolSlug);
  if (!membership) {
    throw new SchoolStudentServiceError(
      "Sessão ou vínculo escolar ativo não encontrado.", 401, "unauthorized",
    );
  }
  if (membership.role !== "school_admin" && membership.role !== "secretary") {
    throw new SchoolStudentServiceError(
      "Somente Direção e Secretaria podem alterar registros de estudantes.",
      403, "forbidden",
    );
  }
  return membership;
}

function requireStudentId(studentId: string) {
  if (!UUID_PATTERN.test(studentId)) {
    throw new SchoolStudentServiceError("Identificador do estudante inválido.", 400, "invalid_student_id");
  }
}

function isIsoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(value + "T00:00:00.000Z");
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

function rpcFailure(error: { code?: string; message?: string } | null, fallback: string): never {
  const code = error?.code;
  if (code === "42501") {
    throw new SchoolStudentServiceError(
      "Seu perfil não tem permissão para alterar este cadastro.", 403, "forbidden",
    );
  }
  if (code === "P0002") {
    throw new SchoolStudentServiceError("Estudante ou contato não encontrado nesta escola.", 404, "student_or_contact_not_found");
  }
  if (code === "22023") {
    throw new SchoolStudentServiceError(error?.message ?? "Os dados informados são inválidos.", 400, "invalid_student_record_input");
  }
  if (code === "23514" || code === "23505" || code === "55000" || code === "40001") {
    throw new SchoolStudentServiceError(error?.message ?? "A alteração conflita com as regras do cadastro escolar.", 409, "student_record_conflict");
  }
  throw new SchoolStudentServiceError(fallback, 503, "student_record_operation_failed");
}

export async function updateSchoolStudentProfile(
  schoolSlug: string,
  input: {
    studentId: string;
    fullName: string;
    preferredName: string | null;
    birthDate: string | null;
  },
): Promise<void> {
  const membership = await requireStudentManager(schoolSlug);
  requireStudentId(input.studentId);
  const fullName = input.fullName.trim();
  const preferredName = input.preferredName?.trim() || null;
  if (fullName.length < 2 || fullName.length > 160) {
    throw new SchoolStudentServiceError("O nome completo deve ter entre 2 e 160 caracteres.", 400, "invalid_student_name");
  }
  if (preferredName && preferredName.length > 160) {
    throw new SchoolStudentServiceError("O nome de preferência não pode exceder 160 caracteres.", 400, "invalid_preferred_name");
  }
  if (input.birthDate !== null && !isIsoDate(input.birthDate)) {
    throw new SchoolStudentServiceError("Data de nascimento inválida.", 400, "invalid_birth_date");
  }

  const supabase = await createClient();
  const { error } = await supabase.rpc("update_school_student_profile", {
    p_school_id: membership.schoolId,
    p_student_id: input.studentId,
    p_full_name: fullName,
    p_preferred_name: preferredName,
    p_birth_date: input.birthDate,
  });
  if (error) rpcFailure(error, "Não foi possível atualizar os dados do estudante.");
}

export type SchoolStudentGuardianInput = Readonly<{
  studentId: string;
  contactId: string | null;
  fullName: string | null;
  email: string | null;
  phone: string | null;
  relationship: string;
  isLegalResponsible: boolean;
  isFinancialResponsible: boolean;
  authorizedPickup: boolean;
  canViewAcademic: boolean;
  canViewFinance: boolean;
  isPrimary: boolean;
  status: "active" | "inactive";
}>;

export async function upsertSchoolStudentGuardian(
  schoolSlug: string,
  input: SchoolStudentGuardianInput,
): Promise<string> {
  const membership = await requireStudentManager(schoolSlug);
  requireStudentId(input.studentId);
  if (input.contactId !== null && !UUID_PATTERN.test(input.contactId)) {
    throw new SchoolStudentServiceError("Identificador do contato inválido.", 400, "invalid_contact_id");
  }
  const relationship = input.relationship.trim();
  if (relationship.length < 2 || relationship.length > 60) {
    throw new SchoolStudentServiceError("Informe o parentesco ou relação com 2 a 60 caracteres.", 400, "invalid_guardian_relationship");
  }
  if (input.contactId === null && (!input.fullName || input.fullName.trim().length < 2)) {
    throw new SchoolStudentServiceError("Informe o nome completo do novo responsável.", 400, "invalid_guardian_name");
  }
  if (input.isPrimary && (!input.isLegalResponsible || input.status !== "active")) {
    throw new SchoolStudentServiceError("O responsável principal precisa estar ativo e ser legalmente responsável.", 400, "invalid_primary_guardian");
  }

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("upsert_school_student_guardian", {
    p_school_id: membership.schoolId,
    p_student_id: input.studentId,
    p_contact_id: input.contactId,
    p_full_name: input.fullName?.trim() || null,
    p_email: input.email,
    p_phone: input.phone,
    p_relationship: relationship,
    p_is_legal_responsible: input.isLegalResponsible,
    p_is_financial_responsible: input.isFinancialResponsible,
    p_authorized_pickup: input.authorizedPickup,
    p_can_view_academic: input.canViewAcademic,
    p_can_view_finance: input.canViewFinance,
    p_is_primary: input.isPrimary,
    p_status: input.status,
  });
  if (error || typeof data !== "string") {
    rpcFailure(error, "Não foi possível salvar o responsável do estudante.");
  }
  return data;
}

export async function closeSchoolStudentRecord(
  schoolSlug: string,
  input: {
    studentId: string;
    recordStatus: "inactive" | "transferred" | "graduated" | "cancelled";
    effectiveOn: string;
    reason: string;
    notes: string | null;
  },
): Promise<boolean> {
  const membership = await requireStudentManager(schoolSlug);
  requireStudentId(input.studentId);
  if (!isIsoDate(input.effectiveOn)) {
    throw new SchoolStudentServiceError("Informe uma data válida para o encerramento.", 400, "invalid_departure_date");
  }
  if (!(DEPARTURE_REASONS[input.recordStatus] ?? []).includes(input.reason)) {
    throw new SchoolStudentServiceError("O motivo não corresponde à situação de saída selecionada.", 400, "invalid_departure_reason");
  }
  const notes = input.notes?.trim() || null;
  if (notes && notes.length > 500) {
    throw new SchoolStudentServiceError("As observações de saída não podem exceder 500 caracteres.", 400, "invalid_departure_notes");
  }

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("close_school_student_record", {
    p_school_id: membership.schoolId,
    p_student_id: input.studentId,
    p_record_status: input.recordStatus,
    p_effective_on: input.effectiveOn,
    p_reason: input.reason,
    p_notes: notes,
  });
  if (error || data !== true) rpcFailure(error, "Não foi possível encerrar o vínculo escolar do estudante.");
  return true;
}
