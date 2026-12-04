import { notFound, redirect } from "next/navigation";
import { getSchoolBySlug } from "@/lib/schools";
import { isSchoolDemoMode, isSupabaseConfigured } from "@/lib/supabase/config";
import { getSchoolMembership } from "@/lib/supabase/school-access";
import PortalStatus from "@/components/portal/portal-status";
import SchoolLoginForm from "./login-form";

type Props = { params: Promise<{ school: string }> };

export default async function SchoolLoginPage({ params }: Props) {
  const { school: slug } = await params;
  const school = getSchoolBySlug(slug);
  if (!school) notFound();
  if (isSchoolDemoMode()) redirect(`/${slug}/portal`);
  if (!isSupabaseConfigured()) redirect(`/${slug}/acesso/configuracao`);

  const membership = await getSchoolMembership(slug);
  if (membership) redirect(`/${slug}/portal`);

  return (
    <PortalStatus schoolSlug={slug} icon="lock" eyebrow="Portal escolar" title="Entrar no portal">
      <p>Use o acesso fornecido pela escola para abrir a sua área.</p>
      <SchoolLoginForm schoolSlug={slug} />
    </PortalStatus>
  );
}
