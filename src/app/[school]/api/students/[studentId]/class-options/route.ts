import { NextResponse, type NextRequest } from "next/server";
import {
  listSchoolStudentTransferClasses,
  SchoolStudentServiceError,
} from "@/lib/supabase/school-students";
import { getSchoolBySlug } from "@/lib/schools";
import { isSupabaseConfigured } from "@/lib/supabase/config";

type RouteProps = { params: Promise<{ school: string; studentId: string }> };

export async function GET(request: NextRequest, { params }: RouteProps) {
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

    const effectiveOn = request.nextUrl.searchParams.get("effectiveOn") ?? "";
    const classes = await listSchoolStudentTransferClasses(school, studentId, effectiveOn);
    return NextResponse.json({ classes }, {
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
      { error: "Não foi possível carregar as turmas para movimentação.", code: "internal_error" },
      { status: 500 },
    );
  }
}
