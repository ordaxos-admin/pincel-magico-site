import { NextResponse, type NextRequest } from "next/server";
import { isSchoolDemoMode, isSupabaseConfigured } from "@/lib/supabase/config";
import { updateSession } from "@/lib/supabase/proxy";

export async function proxy(request: NextRequest) {
  // Without a configured backend, production previews remain fictional and local-only.
  if (isSchoolDemoMode()) return NextResponse.next();

  const schoolSlug = request.nextUrl.pathname.split("/").filter(Boolean)[0] ?? "pincelmagico";

  if (!isSupabaseConfigured()) {
    const setupUrl = request.nextUrl.clone();
    setupUrl.pathname = `/${schoolSlug}/acesso/configuracao`;
    setupUrl.search = "";
    return NextResponse.rewrite(setupUrl);
  }

  return updateSession(request);
}

export const config = {
  matcher: ["/:school/portal/:path*"],
};
