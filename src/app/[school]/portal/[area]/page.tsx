import { notFound, redirect } from "next/navigation";
import { getSchoolBySlug } from "@/lib/schools";
import SchoolOperationsDemo from "../../school-operations-demo";
import SchoolPortalNotReady from "../system-not-ready";
import SecretariatWorkspace from "../secretariat-workspace";
import SchoolAcademicSetup from "../school-academic-setup";
import SchoolFinanceWorkspace from "../school-finance-workspace";
import LivePortalFrame from "@/components/portal/live-portal-frame";
import { isSchoolDemoMode } from "@/lib/supabase/config";
import { getSchoolMembership } from "@/lib/supabase/school-access";
import { getPortalArea } from "@/lib/portal-areas";
import type { SchoolRole } from "@/lib/school-domain";

type Role = Exclude<SchoolRole, "teacher" | "student">;
type PageProps = { params: Promise<{ school: string; area: string }> };

export default async function SchoolOperationsPage({ params }: PageProps) {
  const { school, area: areaSlug } = await params;
  if (!getSchoolBySlug(school)) notFound();
  const area = getPortalArea(areaSlug);
  // Aluno e docente têm rotas próprias; esta rota atende as demais áreas do registro.
  if (!area || area.role === "teacher" || area.role === "student") notFound();
  const role = area.role as Role;

  if (isSchoolDemoMode()) return <SchoolOperationsDemo role={role} />;

  const membership = await getSchoolMembership(school);
  if (!membership) redirect(`/${school}/login`);
  if (membership.role !== role && membership.role !== "school_admin") {
    redirect(`/${school}/acesso/negado`);
  }

  let content = <SchoolPortalNotReady area={area.slug} />;
  if (area.slug === "gestao") content = <SchoolAcademicSetup schoolSlug={school} />;
  if (area.slug === "financeiro") content = <SchoolFinanceWorkspace schoolSlug={school} canApprove={membership.role === "school_admin"} />;
  if (area.slug === "secretaria") content = <SecretariatWorkspace schoolSlug={school} canManagePolicy={membership.role === "school_admin"} />;

  return (
    <LivePortalFrame schoolSlug={school} area={area.slug} role={membership.role}>
      {content}
    </LivePortalFrame>
  );
}
