import { NextResponse, type NextRequest } from "next/server";
import {
  createSchoolClass,
  SchoolAcademicSetupError,
} from "@/lib/supabase/school-academic-setup";
import { getSchoolBySlug } from "@/lib/schools";
import { isSupabaseConfigured } from "@/lib/supabase/config";

type RouteProps = { params: Promise<{ school: string }> };

function jsonError(error: unknown) {
  if (error instanceof SchoolAcademicSetupError) {
    return NextResponse.json(
      { error: error.message, code: error.code },
      { status: error.status },
    );
  }
  return NextResponse.json(
    { error: "Não foi possível cadastrar a turma.", code: "internal_error" },
    { status: 500 },
  );
}

export async function POST(request: NextRequest, { params }: RouteProps) {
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
    if (!body || typeof body !== "object") {
      return NextResponse.json({ error: "O corpo da solicitação é inválido." }, { status: 400 });
    }
    const input = body as Record<string, unknown>;
    if (typeof input.academicYearId !== "string" ||
        typeof input.educationStageId !== "string" ||
        typeof input.name !== "string" ||
        typeof input.shift !== "string") {
      return NextResponse.json(
        { error: "Informe ano letivo, etapa, nome e turno da turma." },
        { status: 400 },
      );
    }
    if (input.section !== undefined && typeof input.section !== "string") {
      return NextResponse.json({ error: "Seção inválida." }, { status: 400 });
    }
    if (input.room !== undefined && input.room !== null && typeof input.room !== "string") {
      return NextResponse.json({ error: "Sala inválida." }, { status: 400 });
    }
    if (input.capacity !== undefined && input.capacity !== null &&
        (typeof input.capacity !== "number" || !Number.isInteger(input.capacity))) {
      return NextResponse.json({ error: "Capacidade inválida." }, { status: 400 });
    }

    const schoolClass = await createSchoolClass(school, {
      academicYearId: input.academicYearId,
      educationStageId: input.educationStageId,
      name: input.name,
      shift: input.shift,
      section: typeof input.section === "string" ? input.section : "",
      room: typeof input.room === "string" ? input.room : null,
      capacity: typeof input.capacity === "number" ? input.capacity : null,
    });

    return NextResponse.json({ schoolClass }, {
      status: 201,
      headers: { "Cache-Control": "private, no-store" },
    });
  } catch (error) {
    return jsonError(error);
  }
}
