import { notFound, redirect } from "next/navigation";
import { getSchoolBySlug } from "@/lib/schools";
import { isSchoolDemoMode, isSupabaseConfigured } from "@/lib/supabase/config";
import { getSchoolMembership } from "@/lib/supabase/school-access";
import SchoolLoginForm from "./login-form";

type Props = { params: Promise<{ school: string }> };

export default async function SchoolLoginPage({ params }: Props) {
  const { school: slug } = await params;
  const school = getSchoolBySlug(slug);
  if (!school) notFound();
  if (isSchoolDemoMode()) redirect(`/${slug}/portal/docente`);
  if (!isSupabaseConfigured()) redirect(`/${slug}/acesso/configuracao`);

  const membership = await getSchoolMembership(slug);
  if (membership) redirect(`/${slug}/portal`);

  return (
    <main style={{ maxWidth: 620, margin: "4rem auto", padding: "2rem", fontFamily: "Arial, sans-serif" }}>
      <p>CENTRO EDUCACIONAL PINCEL MÁGICO</p>
      <h1>Entrar no portal escolar</h1>
      <p>Use o acesso fornecido pela escola.</p>
      <SchoolLoginForm schoolSlug={slug} />
      <p style={{ marginTop: "2rem" }}><a href={`/${slug}`}>Voltar ao site da escola</a></p>
    </main>
  );
}
