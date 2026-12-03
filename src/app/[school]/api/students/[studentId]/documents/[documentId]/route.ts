import { NextResponse } from "next/server";
import {
  getSchoolStudentDocumentSignedUrl,
  SchoolStudentServiceError,
} from "@/lib/supabase/school-students";
import { getSchoolBySlug } from "@/lib/schools";
import { isSupabaseConfigured } from "@/lib/supabase/config";

type RouteProps = { params: Promise<{ school: string; studentId: string; documentId: string }> };

export async function GET(_request: Request, { params }: RouteProps) {
  try {
    const { school, studentId, documentId } = await params;
    if (!getSchoolBySlug(school)) {
      return NextResponse.json({ error: "Escola não encontrada." }, { status: 404 });
    }
    if (!isSupabaseConfigured()) {
      return NextResponse.json(
        { error: "A base oficial da escola ainda não foi configurada.", code: "supabase_not_configured" },
        { status: 503 },
      );
    }

    const signedUrl = await getSchoolStudentDocumentSignedUrl(school, studentId, documentId);
    return NextResponse.redirect(signedUrl, {
      status: 302,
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
      { error: "Não foi possível abrir o documento privado.", code: "internal_error" },
      { status: 500 },
    );
  }
}
