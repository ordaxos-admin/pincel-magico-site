import { NextResponse, type NextRequest } from "next/server";
import { getSchoolBySlug } from "@/lib/schools";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import {
  ENROLLMENT_DOCUMENT_TYPES,
  getSchoolEnrollmentDocumentPolicy,
  SchoolEnrollmentServiceError,
  setSchoolEnrollmentDocumentPolicy,
} from "@/lib/supabase/school-enrollment";

type RouteProps = { params: Promise<{ school: string }> };

function jsonError(error: unknown) {
  if (error instanceof SchoolEnrollmentServiceError) {
    return NextResponse.json(
      { error: error.message, code: error.code },
      { status: error.status },
    );
  }
  return NextResponse.json(
    { error: "Não foi possível processar a política documental.", code: "internal_error" },
    { status: 500 },
  );
}

export async function GET(_request: NextRequest, { params }: RouteProps) {
  try {
    const { school } = await params;
    if (!getSchoolBySlug(school)) {
      return NextResponse.json({ error: "Escola não encontrada." }, { status: 404 });
    }
    if (!isSupabaseConfigured()) {
      return NextResponse.json(
        { error: "A base oficial da escola ainda não foi configurada.", code: "supabase_not_configured" },
        { status: 503 },
      );
    }

    const policy = await getSchoolEnrollmentDocumentPolicy(school);
    return NextResponse.json(
      { ...policy, availableDocumentTypes: ENROLLMENT_DOCUMENT_TYPES },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (error) {
    return jsonError(error);
  }
}

export async function PUT(request: NextRequest, { params }: RouteProps) {
  try {
    const { school } = await params;
    if (!getSchoolBySlug(school)) {
      return NextResponse.json({ error: "Escola não encontrada." }, { status: 404 });
    }
    if (!isSupabaseConfigured()) {
      return NextResponse.json(
        { error: "A base oficial da escola ainda não foi configurada.", code: "supabase_not_configured" },
        { status: 503 },
      );
    }

    const body: unknown = await request.json().catch(() => null);
    if (!body || typeof body !== "object" ||
        !Array.isArray((body as Record<string, unknown>).requiredDocumentTypes)) {
      return NextResponse.json(
        { error: "Envie requiredDocumentTypes como uma lista de tipos documentais." },
        { status: 400 },
      );
    }

    const policy = await setSchoolEnrollmentDocumentPolicy(
      school,
      (body as { requiredDocumentTypes: unknown[] }).requiredDocumentTypes as string[],
    );
    return NextResponse.json(policy, {
      headers: { "Cache-Control": "private, no-store" },
    });
  } catch (error) {
    return jsonError(error);
  }
}
