import { notFound } from "next/navigation";
import { getSchoolBySlug } from "@/lib/schools";
import PortalDemo from "../../portal-demo";

type PageProps = { params: Promise<{ school: string }> };

export default async function TeacherPortalPage({ params }: PageProps) {
  const { school: slug } = await params;
  if (!getSchoolBySlug(slug)) notFound();

  return <PortalDemo role="docente" />;
}
