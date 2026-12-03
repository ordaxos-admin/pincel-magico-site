import { NextResponse } from "next/server";
import { getSchoolFinanceOverview, SchoolFinanceError } from "@/lib/supabase/school-finance";
import { getSchoolBySlug } from "@/lib/schools";
import { isSupabaseConfigured } from "@/lib/supabase/config";

type RouteProps = { params: Promise<{ school: string }> };

export async function GET(_request: Request, { params }: RouteProps) {
  try {
    const { school } = await params;
    if (!getSchoolBySlug(school)) {
      return NextResponse.json({ error: "Escola não encontrada.", code: "school_not_found" }, { status: 404 });
    }
    if (!isSupabaseConfigured()) {
      return NextResponse.json(
        { error: "A base oficial da escola ainda não foi configurada.", code: "supabase_not_configured" },
        { status: 503 },
      );
    }

    const overview = await getSchoolFinanceOverview(school);
    return NextResponse.json({ overview }, {
      headers: { "Cache-Control": "private, no-store" },
    });
  } catch (error) {
    if (error instanceof SchoolFinanceError) {
      return NextResponse.json(
        { error: error.message, code: error.code },
        { status: error.status },
      );
    }
    return NextResponse.json(
      { error: "Não foi possível consultar o Financeiro.", code: "internal_error" },
      { status: 500 },
    );
  }
}
