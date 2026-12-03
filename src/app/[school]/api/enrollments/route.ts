import { NextResponse, type NextRequest } from "next/server";
import {
  confirmSchoolEnrollment,
  listSchoolEnrollmentQueue,
  SchoolEnrollmentServiceError,
} from "@/lib/supabase/school-enrollment";
import { getSchoolBySlug } from "@/lib/schools";
import { isSupabaseConfigured } from "@/lib/supabase/config";

type RouteProps = { params: Promise<{ school: string }> };

function jsonError(error: unknown) {
  if (error instanceof SchoolEnrollmentServiceError) {
    return NextResponse.json(
      { error: error.message, code: error.code },
      { status: error.status },
    );
  }

  return NextResponse.json(
    { error: "Não foi possível concluir a operação escolar.", code: "internal_error" },
    { status: 500 },
  );
}

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function GET(request: NextRequest, { params }: RouteProps) {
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

    const rawStatuses = request.nextUrl.searchParams.get("status");
    const statuses = rawStatuses
      ? rawStatuses.split(",").map((value) => value.trim()).filter(Boolean)
      : undefined;

    const enrollments = await listSchoolEnrollmentQueue(school, statuses);
    return NextResponse.json({ enrollments }, {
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
    if (!isSupabaseConfigured()) {
      return NextResponse.json(
        { error: "A base oficial da escola ainda não foi configurada.", code: "supabase_not_configured" },
        { status: 503 },
      );
    }

    const body: unknown = await request.json().catch(() => null);
    if (!body || typeof body !== "object") {
      return NextResponse.json(
        { error: "O corpo da solicitação é inválido." },
        { status: 400 },
      );
    }

    const input = body as Record<string, unknown>;
    if (input.action !== "confirm" || typeof input.enrollmentId !== "string" ||
        !UUID_PATTERN.test(input.enrollmentId)) {
      return NextResponse.json(
        { error: "Informe uma matrícula válida para confirmação." },
        { status: 400 },
      );
    }

    if (input.classId !== undefined && input.classId !== null &&
        (typeof input.classId !== "string" || !UUID_PATTERN.test(input.classId))) {
      return NextResponse.json({ error: "A turma informada é inválida." }, { status: 400 });
    }

    if (input.startsOn !== undefined && input.startsOn !== null &&
        typeof input.startsOn !== "string") {
      return NextResponse.json({ error: "A data de início é inválida." }, { status: 400 });
    }

    const studentId = await confirmSchoolEnrollment(school, {
      enrollmentId: input.enrollmentId,
      classId: typeof input.classId === "string" ? input.classId : null,
      startsOn: typeof input.startsOn === "string" ? input.startsOn : null,
    });

    return NextResponse.json({ studentId }, {
      headers: { "Cache-Control": "private, no-store" },
    });
  } catch (error) {
    return jsonError(error);
  }
}
