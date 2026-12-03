import { notFound, redirect } from "next/navigation";
import { getSchoolBySlug } from "@/lib/schools";
import SchoolOperationsDemo from "../../school-operations-demo";
import SchoolPortalNotReady from "../system-not-ready";
import SecretariatWorkspace from "../secretariat-workspace";
import SchoolAcademicSetup from "../school-academic-setup";
import SchoolFinanceWorkspace from "../school-finance-workspace";
import { isSchoolDemoMode } from "@/lib/supabase/config";
import { getSchoolMembership } from "@/lib/supabase/school-access";

import type { SchoolRole } from "@/lib/school-domain";
type Role = Exclude<SchoolRole, "teacher" | "student">;
type PageProps = { params: Promise<{ school: string; area: string }> };

const roleByArea: Record<string, Role> = {
  gestao: "school_admin",
  secretaria: "secretary",
  coordenacao: "coordinator",
  responsavel: "guardian",
  financeiro: "finance",
  biblioteca: "librarian",
  operacoes: "operations",
};

export default async function SchoolOperationsPage({ params }: PageProps) {
  const { school, area } = await params;
  if (!getSchoolBySlug(school)) notFound();
  const role = roleByArea[area];
  if (!role) notFound();

  if (isSchoolDemoMode()) return <SchoolOperationsDemo role={role} />;

  const membership = await getSchoolMembership(school);
  if (!membership) redirect(`/${school}/login`);
  if (membership.role !== role && membership.role !== "school_admin") {
    redirect(`/${school}/acesso/negado`);
  }

  if (area === "gestao") {
    return <SchoolAcademicSetup schoolSlug={school} />;
  }

  if (area === "financeiro") {
    return <SchoolFinanceWorkspace schoolSlug={school} canApprove={membership.role === "school_admin"} />;
  }

  if (area === "secretaria") {
    return (
      <SecretariatWorkspace
        schoolSlug={school}
        canManagePolicy={membership.role === "school_admin"}
      />
    );
  }

  return <SchoolPortalNotReady area={area} />;
}
