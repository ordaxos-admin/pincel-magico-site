import { notFound, redirect } from "next/navigation";
import { getSchoolBySlug } from "@/lib/schools";
import { isSchoolDemoMode } from "@/lib/supabase/config";
import { getSchoolMembership } from "@/lib/supabase/school-access";

type Props = { params: Promise<{ school: string }> };

const routeByRole = {
  school_admin: "gestao",
  secretary: "secretaria",
  coordinator: "coordenacao",
  teacher: "docente",
  finance: "financeiro",
  librarian: "biblioteca",
  operations: "operacoes",
  student: "aluno",
  guardian: "responsavel",
} as const;

export default async function SchoolPortalEntry({ params }: Props) {
  const { school: slug } = await params;
  if (!getSchoolBySlug(slug)) notFound();

  if (isSchoolDemoMode()) redirect(`/${slug}/portal/docente`);

  const membership = await getSchoolMembership(slug);
  if (!membership) redirect(`/${slug}/login`);

  redirect(`/${slug}/portal/${routeByRole[membership.role]}`);
}
