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

  const keywords = [
    "escola particular Salvador",
    "educação infantil Salvador",
    "ensino fundamental Salvador",
    "Chapada do Rio Vermelho",
    "escola em Salvador",
    "matrículas 2027",
    "educação de qualidade",
    "escola climatizada",
    "escola acessível",
    school.name,
  ];

  return {
    title: `${school.name} — Educação que inspira, inclui e transforma`,
    description: school.description,
    keywords: keywords.join(", "),
    authors: [{ name: school.name }],
    creator: school.name,
    publisher: school.name,
    robots: {
      index: true,
      follow: true,
      googleBot: {
        index: true,
        follow: true,
        "max-image-preview": "large",
        "max-snippet": -1,
      },
    },
    openGraph: {
      type: "website",
      locale: "pt_BR",
      url: `https://www.pincelmagico.com.br/${slug}`,
      siteName: school.name,
      title: `${school.name} — Educação que inspira, inclui e transforma`,
      description: school.description,
      images: [
        {
          ...institutionalImage,
          type: "image/png",
          secureUrl: institutionalImage.url,
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      site: "@_magicopincel",
      creator: "@_magicopincel",
      title: `${school.name} — Educação que inspira, inclui e transforma`,
      description: school.description,
      images: [institutionalImage.url],
    },
    alternates: {
      canonical: `https://www.pincelmagico.com.br/${slug}`,
    },
    verification: {
      // Adicionar quando houver: google, yandex, etc
    },
  };
}

export default async function SchoolPage({ params }: PageProps) {
  const { school: slug } = await params;
  const school = getSchoolBySlug(slug);
  if (!school) notFound();

  return <SchoolHome />;
}
