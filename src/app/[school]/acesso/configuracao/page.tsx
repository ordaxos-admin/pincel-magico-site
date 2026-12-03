import { notFound } from "next/navigation";
import { getSchoolBySlug } from "@/lib/schools";

type Props = { params: Promise<{ school: string }> };

export default async function PortalConfigurationPage({ params }: Props) {
  const { school: slug } = await params;
  const school = getSchoolBySlug(slug);
  if (!school) notFound();

  return (
    <main style={{ maxWidth: 720, margin: "4rem auto", padding: "2rem", fontFamily: "Arial, sans-serif" }}>
      <p style={{ letterSpacing: ".12em", fontSize: ".75rem" }}>CENTRO EDUCACIONAL PINCEL MÁGICO</p>
      <h1>Portal escolar ainda não configurado</h1>
      <p>
        O acesso operacional está bloqueado porque a autenticação e a base oficial da escola
        ainda não foram conectadas.
      </p>
      <p>
        Nenhum dado de demonstração será apresentado como registro oficial. Solicite à direção
        a conclusão da configuração antes de utilizar o portal.
      </p>
      <a href={`/${slug}`}>Voltar ao site da escola</a>
    </main>
  );
}
