import { NextResponse, type NextRequest } from "next/server";
import { updateSchoolStudentProfile } from "@/lib/supabase/school-student-records";
import { SchoolStudentServiceError } from "@/lib/supabase/school-students";
import { getSchoolBySlug } from "@/lib/schools";
import { isSupabaseConfigured } from "@/lib/supabase/config";

type RouteProps = { params: Promise<{ school: string; studentId: string }> };

export async function PUT(request: NextRequest, { params }: RouteProps) {
  try {
    const { school, studentId } = await params;
    if (!getSchoolBySlug(school)) {
      return NextResponse.json({ error: "Escola nÃ£o encontrada." }, { status: 404 });
    }
    if (!isSupabaseConfigured()) {
      return NextResponse.json(
        { error: "A base oficial da escola ainda nÃ£o foi configurada.", code: "supabase_not_configured" },
        { status: 503 },
      );
    }

    const body: unknown = await request.json().catch(() => null);
    if (!body || typeof body !== "object") {
      return NextResponse.json({ error: "O corpo da solicitaÃ§Ã£o Ã© invÃ¡lido." }, { status: 400 });
    }
    const input = body as Record<string, unknown>;
    if (typeof input.fullName !== "string" ||
        !(input.preferredName === null || typeof input.preferredName === "string") ||
        !(input.birthDate === null || typeof input.birthDate === "string")) {
      return NextResponse.json(
        { error: "Informe nome completo, nome de preferÃªncia e data de nascimento." },
        { status: 400 },
      );
    }

    await updateSchoolStudentProfile(school, {
      studentId,
      fullName: input.fullName,
      preferredName: input.preferredName,
      birthDate: input.birthDate,
    });
    return NextResponse.json({ updated: true }, {
      headers: { "Cache-Control": "private, no-store" },
    });
  } catch (error) {
    if (error instanceof SchoolStudentServiceError) {
      return NextResponse.json({ error: error.message, code: error.code }, { status: error.status });
    }
    return NextResponse.json(
      { error: "NÃ£o foi possÃ­vel atualizar os dados do estudante.", code: "internal_error" },
      { status: 500 },
    );
  }
}
