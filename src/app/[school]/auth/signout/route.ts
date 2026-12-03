import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getSchoolBySlug } from "@/lib/schools";

type Props = { params: Promise<{ school: string }> };

export async function POST(request: NextRequest, { params }: Props) {
  const { school: slug } = await params;
  if (!getSchoolBySlug(slug)) {
    return new NextResponse("Not found", { status: 404 });
  }

  const supabase = await createClient();
  await supabase.auth.signOut();

  const destination = new URL(`/${slug}/login`, request.url);
  return NextResponse.redirect(destination, { status: 303 });
}
