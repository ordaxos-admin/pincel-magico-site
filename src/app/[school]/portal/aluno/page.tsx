import { notFound, redirect } from "next/navigation";
import { getSchoolBySlug } from "@/lib/schools";
import PortalDemo from "../../portal-demo";
import SchoolPortalNotReady from "../system-not-ready";
import LivePortalFrame from "@/components/portal/live-portal-frame";
import { isSchoolDemoMode } from "@/lib/supabase/config";
import { getSchoolMembership } from "@/lib/supabase/school-access";

type PageProps = { params: Promise<{ school: string }> };

export default async function StudentPortalPage({ params }: PageProps) {
  const { school: slug } = await params;
  if (!getSchoolBySlug(slug)) notFound();
  if (isSchoolDemoMode()) return <PortalDemo role="student" />;

  const membership = await getSchoolMembership(slug);
  if (!membership) redirect(`/${slug}/login`);
  if (membership.role !== "student" && membership.role !== "school_admin") {
    redirect(`/${slug}/acesso/negado`);
  }

  return (
    <LivePortalFrame schoolSlug={slug} area="aluno" role={membership.role}>
      <SchoolPortalNotReady area="aluno" />
    </LivePortalFrame>
  );
}
