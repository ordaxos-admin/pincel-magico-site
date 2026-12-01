import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getSchoolBySlug } from "@/lib/schools";
import SchoolHome from "./school-home";

type PageProps = { params: Promise<{ school: string }> };

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { school: slug } = await params;
  const school = getSchoolBySlug(slug);
  if (!school) return {};

  return {
    title: school.name,
    description: school.description,
  };
}

export default async function SchoolPage({ params }: PageProps) {
  const { school: slug } = await params;
  const school = getSchoolBySlug(slug);
  if (!school) notFound();

  return <SchoolHome />;
}
