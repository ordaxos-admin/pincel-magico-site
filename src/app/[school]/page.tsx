import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getSchoolBySlug } from "@/lib/schools";
import SchoolHome from "./school-home";

type PageProps = { params: Promise<{ school: string }> };

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { school: slug } = await params;
  const school = getSchoolBySlug(slug);
  if (!school) return {};

  const institutionalImage = {
    url: "/assets/fachada-escola.png",
    width: 1050,
    height: 700,
    alt: `Fachada do ${school.name}`,
  };

  return {
    title: school.name,
    description: school.description,
    openGraph: {
      type: "website",
      locale: "pt_BR",
      siteName: school.name,
      title: school.name,
      description: school.description,
      images: [institutionalImage],
    },
    twitter: {
      card: "summary_large_image",
      title: school.name,
      description: school.description,
      images: [institutionalImage.url],
    },
  };
}

export default async function SchoolPage({ params }: PageProps) {
  const { school: slug } = await params;
  const school = getSchoolBySlug(slug);
  if (!school) notFound();

  return <SchoolHome />;
}
