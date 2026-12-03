import { NextResponse, type NextRequest } from "next/server";
import {
  createSchoolAcademicTerm,
  SchoolAcademicSetupError,
} from "@/lib/supabase/school-academic-setup";
import { getSchoolBySlug } from "@/lib/schools";
import { isSupabaseConfigured } from "@/lib/supabase/config";

type RouteProps = { params: Promise<{ school: string }> };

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
        typeof input.label !== "string" ||
        typeof input.termType !== "string" ||
        typeof input.startsOn !== "string" ||
        typeof input.endsOn !== "string") {
      return NextResponse.json(
        { error: "Informe ano letivo, nome, tipo e datas do período." },
        { status: 400 },
      );
    }

    const academicTerm = await createSchoolAcademicTerm(school, {
      academicYearId: input.academicYearId,
      label: input.label,
      termType: input.termType,
      startsOn: input.startsOn,
      endsOn: input.endsOn,
    });
    return NextResponse.json({ academicTerm }, {
      status: 201,
      headers: { "Cache-Control": "private, no-store" },
    });
  } catch (error) {
    if (error instanceof SchoolAcademicSetupError) {
      return NextResponse.json(
        { error: error.message, code: error.code },
        { status: error.status },
      );
    }
    return NextResponse.json(
      { error: "Não foi possível cadastrar o período acadêmico.", code: "internal_error" },
      { status: 500 },
    );
  }
}
