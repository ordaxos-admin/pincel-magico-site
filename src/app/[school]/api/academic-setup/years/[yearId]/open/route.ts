import { NextResponse } from "next/server";
import {
  openSchoolAcademicYear,
  SchoolAcademicSetupError,
} from "@/lib/supabase/school-academic-setup";
import { getSchoolBySlug } from "@/lib/schools";
import { isSupabaseConfigured } from "@/lib/supabase/config";

type RouteProps = { params: Promise<{ school: string; yearId: string }> };

export async function POST(_request: Request, { params }: RouteProps) {
  try {
    const { school, yearId } = await params;
    if (!getSchoolBySlug(school)) {
      return NextResponse.json({ error: "Escola não encontrada." }, { status: 404 });
    }
    if (!isSupabaseConfigured()) {
      return NextResponse.json(
        { error: "A base oficial da escola ainda não foi configurada.", code: "supabase_not_configured" },
        { status: 503 },
      );
    }

    const academicYearId = await openSchoolAcademicYear(school, yearId);
    return NextResponse.json({ academicYearId, status: "open" }, {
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
      { error: "Não foi possível abrir o ano letivo.", code: "internal_error" },
      { status: 500 },
    );
  }
}
