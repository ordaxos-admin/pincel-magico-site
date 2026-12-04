import { notFound, redirect } from "next/navigation";
import { getSchoolBySlug } from "@/lib/schools";
import PortalDemo from "../../portal-demo";
import SchoolAttendanceWorkspace from "../school-attendance-workspace";
import LivePortalFrame from "@/components/portal/live-portal-frame";
import { isSchoolDemoMode } from "@/lib/supabase/config";
import { getSchoolMembership } from "@/lib/supabase/school-access";

type PageProps = { params: Promise<{ school: string }> };

export default async function TeacherPortalPage({ params }: PageProps) {
  const { school: slug } = await params;
  if (!getSchoolBySlug(slug)) notFound();
  if (isSchoolDemoMode()) return <PortalDemo role="teacher" />;

  const membership = await getSchoolMembership(slug);
  if (!membership) redirect(`/${slug}/login`);
  if (membership.role !== "teacher" && membership.role !== "school_admin") {
    redirect(`/${slug}/acesso/negado`);
  }

  return (
    <LivePortalFrame schoolSlug={slug} area="docente" role={membership.role}>
      <SchoolAttendanceWorkspace schoolSlug={slug} canManageAsAdmin={membership.role === "school_admin"} />
    </LivePortalFrame>
  );
}
