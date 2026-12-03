import { NextResponse, type NextRequest } from "next/server";
import { closeSchoolStudentRecord } from "@/lib/supabase/school-student-records";
import { SchoolStudentServiceError } from "@/lib/supabase/school-students";
import { getSchoolBySlug } from "@/lib/schools";
import { isSupabaseConfigured } from "@/lib/supabase/config";

type RouteProps = { params: Promise<{ school: string; studentId: string }> };

export async function POST(request: NextRequest, { params }: RouteProps) {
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
    if (!(input.recordStatus === "inactive" || input.recordStatus === "transferred" ||
          input.recordStatus === "graduated" || input.recordStatus === "cancelled") ||
        typeof input.effectiveOn !== "string" || typeof input.reason !== "string" ||
        !(input.notes === null || typeof input.notes === "string")) {
      return NextResponse.json(
        { error: "Informe a situaÃ§Ã£o de saÃ­da, data, motivo e observaÃ§Ãµes vÃ¡lidas." },
        { status: 400 },
      );
    }

    await closeSchoolStudentRecord(school, {
      studentId,
      recordStatus: input.recordStatus,
      effectiveOn: input.effectiveOn,
      reason: input.reason,
      notes: input.notes,
    });
    return NextResponse.json({ closed: true }, {
      headers: { "Cache-Control": "private, no-store" },
    });
  } catch (error) {
    if (error instanceof SchoolStudentServiceError) {
      return NextResponse.json({ error: error.message, code: error.code }, { status: error.status });
    }
    return NextResponse.json(
      { error: "NÃ£o foi possÃ­vel encerrar o vÃ­nculo escolar do estudante.", code: "internal_error" },
      { status: 500 },
    );
  }
}
