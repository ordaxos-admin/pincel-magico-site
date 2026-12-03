import { NextResponse, type NextRequest } from "next/server";
import { upsertSchoolStudentGuardian } from "@/lib/supabase/school-student-records";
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
    const stringOrNull = (value: unknown): value is string | null => value === null || typeof value === "string";
    const booleanValue = (value: unknown, fallback: boolean) => typeof value === "boolean" ? value : fallback;
    if (!(input.contactId === null || typeof input.contactId === "string") ||
        !stringOrNull(input.fullName) || !stringOrNull(input.email) ||
        !stringOrNull(input.phone) || typeof input.relationship !== "string" ||
        !(input.status === "active" || input.status === "inactive")) {
      return NextResponse.json({ error: "Os dados do responsÃ¡vel estÃ£o incompletos ou invÃ¡lidos." }, { status: 400 });
    }

    const guardianId = await upsertSchoolStudentGuardian(school, {
      studentId,
      contactId: input.contactId,
      fullName: input.fullName,
      email: input.email,
      phone: input.phone,
      relationship: input.relationship,
      isLegalResponsible: booleanValue(input.isLegalResponsible, false),
      isFinancialResponsible: booleanValue(input.isFinancialResponsible, false),
      authorizedPickup: booleanValue(input.authorizedPickup, false),
      canViewAcademic: booleanValue(input.canViewAcademic, true),
      canViewFinance: booleanValue(input.canViewFinance, false),
      isPrimary: booleanValue(input.isPrimary, false),
      status: input.status,
    });
    return NextResponse.json({ guardianId, saved: true }, {
      headers: { "Cache-Control": "private, no-store" },
    });
  } catch (error) {
    if (error instanceof SchoolStudentServiceError) {
      return NextResponse.json({ error: error.message, code: error.code }, { status: error.status });
    }
    return NextResponse.json(
      { error: "NÃ£o foi possÃ­vel salvar o responsÃ¡vel do estudante.", code: "internal_error" },
      { status: 500 },
    );
  }
}
