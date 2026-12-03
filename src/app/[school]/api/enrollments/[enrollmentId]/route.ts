import { NextResponse, type NextRequest } from "next/server";
import { getSchoolBySlug } from "@/lib/schools";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import {
  getSchoolEnrollmentDetail,
  SchoolEnrollmentServiceError,
} from "@/lib/supabase/school-enrollment";

type RouteProps = {
  params: Promise<{ school: string; enrollmentId: string }>;
};

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function GET(_request: NextRequest, { params }: RouteProps) {
  try {
    const { school, enrollmentId } = await params;
    if (!getSchoolBySlug(school)) {
      return NextResponse.json({ error: "Escola não encontrada." }, { status: 404 });
    }
    if (!UUID_PATTERN.test(enrollmentId)) {
      return NextResponse.json({ error: "Identificador de matrícula inválido." }, { status: 400 });
    }
    if (!isSupabaseConfigured()) {
      return NextResponse.json(
        { error: "A base oficial da escola ainda não foi configurada.", code: "supabase_not_configured" },
        { status: 503 },
      );
    }

    const enrollment = await getSchoolEnrollmentDetail(school, enrollmentId);
    return NextResponse.json(enrollment, {
      headers: { "Cache-Control": "private, no-store" },
    });
  } catch (error) {
    if (error instanceof SchoolEnrollmentServiceError) {
      return NextResponse.json(
        { error: error.message, code: error.code },
        { status: error.status },
      );
    }
    return NextResponse.json(
      { error: "Não foi possível carregar a matrícula.", code: "internal_error" },
      { status: 500 },
    );
  }
}
