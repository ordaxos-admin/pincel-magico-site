import "server-only";

import { createClient } from "./server";
import { getSchoolMembership } from "./school-access";
import { SchoolEnrollmentServiceError } from "./school-enrollment";

export type EnrollmentDocumentDecision = "verified" | "rejected";
export type EnrollmentDocumentRejectionReason =
  | "illegible"
  | "wrong_document"
  | "expired"
  | "incomplete"
  | "other";

const REJECTION_REASONS = new Set<EnrollmentDocumentRejectionReason>([
  "illegible",
  "wrong_document",
  "expired",
  "incomplete",
  "other",
]);

async function requireEnrollmentManager(schoolSlug: string) {
  const membership = await getSchoolMembership(schoolSlug);
  if (!membership) {
    throw new SchoolEnrollmentServiceError(
      "Sessão ou vínculo escolar ativo não encontrado.",
      401,
      "unauthorized",
    );
  }
  if (membership.role !== "school_admin" && membership.role !== "secretary") {
    throw new SchoolEnrollmentServiceError(
      "Somente Direção e Secretaria podem consultar ou conferir documentos de matrícula.",
      403,
      "forbidden",
    );
  }
  return membership;
}

export async function getEnrollmentDocumentSignedUrl(
  schoolSlug: string,
  enrollmentId: string,
  documentId: string,
): Promise<string> {
  const membership = await requireEnrollmentManager(schoolSlug);
  const supabase = await createClient();

  const { data: document, error } = await supabase
    .from("student_documents")
    .select("id, storage_bucket, storage_object_key, status")
    .eq("school_id", membership.schoolId)
    .eq("enrollment_id", enrollmentId)
    .eq("id", documentId)
    .maybeSingle();

  if (error || !document) {
    throw new SchoolEnrollmentServiceError(
      "Documento não encontrado nesta matrícula.",
      404,
      "enrollment_document_not_found",
    );
  }

  if (document.storage_bucket !== "school-private-documents" ||
      typeof document.storage_object_key !== "string" ||
      !document.storage_object_key) {
    throw new SchoolEnrollmentServiceError(
      "O documento não possui uma referência válida ao armazenamento privado.",
      409,
      "invalid_private_document_reference",
    );
  }

  if (document.status === "pending_upload") {
    throw new SchoolEnrollmentServiceError(
      "O arquivo ainda não foi recebido no armazenamento privado.",
      409,
      "document_not_uploaded",
    );
  }

  const { data: signed, error: signedError } = await supabase.storage
    .from("school-private-documents")
    .createSignedUrl(document.storage_object_key, 60);

  if (signedError || !signed?.signedUrl) {
    throw new SchoolEnrollmentServiceError(
      "Não foi possível abrir o arquivo privado. Verifique o envio e as permissões do armazenamento.",
      503,
      "private_document_unavailable",
    );
  }

  return signed.signedUrl;
}

export async function reviewEnrollmentDocument(
  schoolSlug: string,
  enrollmentId: string,
  documentId: string,
  decision: EnrollmentDocumentDecision,
  reason: EnrollmentDocumentRejectionReason | null,
): Promise<void> {
  const membership = await requireEnrollmentManager(schoolSlug);

  if (decision !== "verified" && decision !== "rejected") {
    throw new SchoolEnrollmentServiceError(
      "Decisão documental inválida.",
      400,
      "invalid_document_decision",
    );
  }
  if (decision === "rejected" && (!reason || !REJECTION_REASONS.has(reason))) {
    throw new SchoolEnrollmentServiceError(
      "Informe um motivo válido para rejeitar o documento.",
      400,
      "invalid_document_rejection_reason",
    );
  }
  if (decision === "verified" && reason !== null) {
    throw new SchoolEnrollmentServiceError(
      "Documentos verificados não devem conter motivo de rejeição.",
      400,
      "unexpected_document_rejection_reason",
    );
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("student_documents")
    .update({
      status: decision,
      reviewed_by: membership.userId,
      reviewed_at: new Date().toISOString(),
      review_reason: decision === "rejected" ? reason : null,
    })
    .eq("school_id", membership.schoolId)
    .eq("enrollment_id", enrollmentId)
    .eq("id", documentId)
    .eq("status", "received")
    .select("id")
    .maybeSingle();

  if (error) {
    throw new SchoolEnrollmentServiceError(
      "Não foi possível registrar a conferência documental.",
      503,
      "document_review_failed",
    );
  }
  if (!data) {
    throw new SchoolEnrollmentServiceError(
      "O documento não está mais no estado recebido. Atualize a matrícula antes de tentar novamente.",
      409,
      "document_not_reviewable",
    );
  }
}
