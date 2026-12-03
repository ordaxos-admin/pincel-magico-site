import { NextResponse, type NextRequest } from "next/server";
import {
  getEnrollmentDocumentSignedUrl,
  reviewEnrollmentDocument,
} from "@/lib/supabase/school-enrollment-documents";
import type {
  EnrollmentDocumentDecision,
  EnrollmentDocumentRejectionReason,
} from "@/lib/supabase/school-enrollment-documents";
import { SchoolEnrollmentServiceError } from "@/lib/supabase/school-enrollment";
import { getSchoolBySlug } from "@/lib/schools";
import { isSupabaseConfigured } from "@/lib/supabase/config";

type RouteProps = {
  params: Promise<{ school: string; enrollmentId: string; documentId: string }>;
};

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const REJECTION_REASONS = new Set<EnrollmentDocumentRejectionReason>([
  "illegible",
  "wrong_document",
  "expired",
  "incomplete",
  "other",
]);

function jsonError(error: unknown) {
  if (error instanceof SchoolEnrollmentServiceError) {
    return NextResponse.json(
      { error: error.message, code: error.code },
      { status: error.status },
    );
  }
  return NextResponse.json(
    { error: "Não foi possível processar o documento da matrícula.", code: "internal_error" },
    { status: 500 },
  );
}

function validIds(enrollmentId: string, documentId: string): boolean {
  return UUID_PATTERN.test(enrollmentId) && UUID_PATTERN.test(documentId);
}

/** Opens a document using a short-lived signed URL after checking the current school membership. */
export async function GET(_request: NextRequest, { params }: RouteProps) {
  try {
    const { school, enrollmentId, documentId } = await params;
    if (!getSchoolBySlug(school)) {
      return NextResponse.json({ error: "Escola não encontrada." }, { status: 404 });
    }
    if (!validIds(enrollmentId, documentId)) {
      return NextResponse.json(
        { error: "Identificador de matrícula ou documento inválido." },
        { status: 400 },
      );
    }
    if (!isSupabaseConfigured()) {
      return NextResponse.json(
        { error: "A base oficial da escola ainda não foi configurada.", code: "supabase_not_configured" },
        { status: 503 },
      );
    }

    const signedUrl = await getEnrollmentDocumentSignedUrl(school, enrollmentId, documentId);
    return NextResponse.redirect(signedUrl, {
      status: 302,
      headers: { "Cache-Control": "private, no-store" },
    });
  } catch (error) {
    return jsonError(error);
  }
}

/** Verifies or rejects only received enrollment documents. */
export async function POST(request: NextRequest, { params }: RouteProps) {
  try {
    const { school, enrollmentId, documentId } = await params;
    if (!getSchoolBySlug(school)) {
      return NextResponse.json({ error: "Escola não encontrada." }, { status: 404 });
    }
    if (!validIds(enrollmentId, documentId)) {
      return NextResponse.json(
        { error: "Identificador de matrícula ou documento inválido." },
        { status: 400 },
      );
    }
    if (!isSupabaseConfigured()) {
      return NextResponse.json(
        { error: "A base oficial da escola ainda não foi configurada.", code: "supabase_not_configured" },
        { status: 503 },
      );
    }

    const body: unknown = await request.json().catch(() => null);
    if (!body || typeof body !== "object") {
      return NextResponse.json({ error: "O corpo da solicitação é inválido." }, { status: 400 });
    }
    const input = body as Record<string, unknown>;
    const decision = input.decision;
    const reason = input.reason;

    if (decision !== "verified" && decision !== "rejected") {
      return NextResponse.json(
        { error: "A decisão deve ser verified ou rejected.", code: "invalid_document_decision" },
        { status: 400 },
      );
    }
    if (decision === "rejected" &&
        (typeof reason !== "string" || !REJECTION_REASONS.has(reason as EnrollmentDocumentRejectionReason))) {
      return NextResponse.json(
        { error: "Selecione um motivo válido para rejeitar o documento.", code: "invalid_document_rejection_reason" },
        { status: 400 },
      );
    }
    if (decision === "verified" && reason !== undefined && reason !== null) {
      return NextResponse.json(
        { error: "Não envie motivo de rejeição para um documento verificado." },
        { status: 400 },
      );
    }

    await reviewEnrollmentDocument(
      school,
      enrollmentId,
      documentId,
      decision as EnrollmentDocumentDecision,
      decision === "rejected" ? reason as EnrollmentDocumentRejectionReason : null,
    );
    return NextResponse.json({ reviewed: true, decision }, {
      headers: { "Cache-Control": "private, no-store" },
    });
  } catch (error) {
    return jsonError(error);
  }
}
