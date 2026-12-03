import { NextResponse, type NextRequest } from "next/server";
import {
  createSchoolAcademicYear,
  getSchoolAcademicSetup,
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
    { error: "Não foi possível processar a configuração acadêmica.", code: "internal_error" },
    { status: 500 },
  );
}

function unavailable() {
  return NextResponse.json(
    { error: "A base oficial da escola ainda não foi configurada.", code: "supabase_not_configured" },
    { status: 503 },
  );
}

export async function GET(_request: NextRequest, { params }: RouteProps) {
  try {
    const { school } = await params;
    if (!getSchoolBySlug(school)) {
      return NextResponse.json({ error: "Escola não encontrada." }, { status: 404 });
    }
    if (!isSupabaseConfigured()) return unavailable();

    const setup = await getSchoolAcademicSetup(school);
    return NextResponse.json(setup, {
      headers: { "Cache-Control": "private, no-store" },
    });
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(request: NextRequest, { params }: RouteProps) {
  try {
    const { school } = await params;
    if (!getSchoolBySlug(school)) {
      return NextResponse.json({ error: "Escola não encontrada." }, { status: 404 });
    }
    if (!isSupabaseConfigured()) return unavailable();

    const body: unknown = await request.json().catch(() => null);
    if (!body || typeof body !== "object") {
      return NextResponse.json({ error: "O corpo da solicitação é inválido." }, { status: 400 });
    }
    const input = body as Record<string, unknown>;
    if (input.action !== "create_year" ||
        typeof input.label !== "string" ||
        typeof input.startsOn !== "string" ||
        typeof input.endsOn !== "string") {
      return NextResponse.json(
        { error: "Informe nome, data inicial e data final do ano letivo." },
        { status: 400 },
      );
    }

    const academicYear = await createSchoolAcademicYear(school, {
      label: input.label,
      startsOn: input.startsOn,
      endsOn: input.endsOn,
    });
    return NextResponse.json({ academicYear }, {
      status: 201,
      headers: { "Cache-Control": "private, no-store" },
    });
  } catch (error) {
    return jsonError(error);
  }
}
