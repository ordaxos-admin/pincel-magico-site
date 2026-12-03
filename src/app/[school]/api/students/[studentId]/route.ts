import { NextResponse } from "next/server";
import { getSchoolStudentDetail, SchoolStudentServiceError } from "@/lib/supabase/school-students";
import { getSchoolBySlug } from "@/lib/schools";
import { isSupabaseConfigured } from "@/lib/supabase/config";

type RouteProps = { params: Promise<{ school: string; studentId: string }> };

export async function GET(_request: Request, { params }: RouteProps) {
  try {
    const { school, studentId } = await params;
    if (!getSchoolBySlug(school)) {
      return NextResponse.json({ error: "Escola não encontrada." }, { status: 404 });
    }
    if (!isSupabaseConfigured()) {
      return NextResponse.json(
        { error: "A base oficial da escola ainda não foi configurada.", code: "supabase_not_configured" },
        { status: 503 },
      );
    }

    const detail = await getSchoolStudentDetail(school, studentId);
    return NextResponse.json(detail, {
      headers: { "Cache-Control": "private, no-store" },
    });
  } catch (error) {
    if (error instanceof SchoolStudentServiceError) {
      return NextResponse.json(
        { error: error.message, code: error.code },
        { status: error.status },
      );
    }
    return NextResponse.json(
      { error: "Não foi possível abrir a ficha do estudante.", code: "internal_error" },
      { status: 500 },
    );
  }
}
