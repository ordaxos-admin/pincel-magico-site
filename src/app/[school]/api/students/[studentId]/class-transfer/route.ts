import { NextResponse, type NextRequest } from "next/server";
import { transferSchoolStudentClass, SchoolStudentServiceError } from "@/lib/supabase/school-students";
import { getSchoolBySlug } from "@/lib/schools";
import { isSupabaseConfigured } from "@/lib/supabase/config";

type RouteProps = { params: Promise<{ school: string; studentId: string }> };

export async function POST(request: NextRequest, { params }: RouteProps) {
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

    const body: unknown = await request.json().catch(() => null);
    if (!body || typeof body !== "object") {
      return NextResponse.json({ error: "O corpo da solicitação é inválido." }, { status: 400 });
    }
    const input = body as Record<string, unknown>;
    if (typeof input.targetClassId !== "string" ||
        typeof input.effectiveOn !== "string" ||
        typeof input.reason !== "string") {
      return NextResponse.json(
        { error: "Informe turma de destino, data efetiva e motivo da movimentação." },
        { status: 400 },
      );
    }

    const placementId = await transferSchoolStudentClass(school, {
      studentId,
      targetClassId: input.targetClassId,
      effectiveOn: input.effectiveOn,
      reason: input.reason,
    });

    return NextResponse.json({ placementId, transferred: true }, {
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
      { error: "Não foi possível movimentar o estudante.", code: "internal_error" },
      { status: 500 },
    );
  }
}
