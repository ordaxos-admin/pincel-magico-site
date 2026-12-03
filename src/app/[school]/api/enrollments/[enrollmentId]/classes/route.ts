import { NextResponse } from "next/server";
import {
  listSchoolEnrollmentClasses,
} from "@/lib/supabase/school-enrollment-classes";
import { SchoolEnrollmentServiceError } from "@/lib/supabase/school-enrollment";
import { getSchoolBySlug } from "@/lib/schools";
import { isSupabaseConfigured } from "@/lib/supabase/config";

type RouteProps = {
  params: Promise<{ school: string; enrollmentId: string }>;
};

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function jsonError(error: unknown) {
  if (error instanceof SchoolEnrollmentServiceError) {
    return NextResponse.json(
      { error: error.message, code: error.code },
      { status: error.status },
    );
  }

  return NextResponse.json(
    { error: "Não foi possível carregar as turmas desta matrícula.", code: "internal_error" },
    { status: 500 },
  );
}

export async function GET(_request: Request, { params }: RouteProps) {
  try {
    const { school, enrollmentId } = await params;
    if (!getSchoolBySlug(school)) {
      return NextResponse.json({ error: "Escola não encontrada." }, { status: 404 });
    }
    if (!UUID_PATTERN.test(enrollmentId)) {
      return NextResponse.json(
        { error: "Identificador de matrícula inválido.", code: "invalid_enrollment_id" },
        { status: 400 },
      );
    }
    if (!isSupabaseConfigured()) {
      return NextResponse.json(
        { error: "A base oficial da escola ainda não foi configurada.", code: "supabase_not_configured" },
        { status: 503 },
      );
    }

    const classes = await listSchoolEnrollmentClasses(school, enrollmentId);
    return NextResponse.json({ classes }, {
      headers: { "Cache-Control": "private, no-store" },
    });
  } catch (error) {
    return jsonError(error);
  }
}
