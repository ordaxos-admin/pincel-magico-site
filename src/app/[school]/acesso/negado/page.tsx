import { notFound } from "next/navigation";
import { getSchoolBySlug } from "@/lib/schools";

type Props = { params: Promise<{ school: string }> };

export default async function AccessDeniedPage({ params }: Props) {
  const { school: slug } = await params;
  if (!getSchoolBySlug(slug)) notFound();

  return (
    <main style={{ maxWidth: 720, margin: "4rem auto", padding: "2rem", fontFamily: "Arial, sans-serif" }}>
      <h1>Acesso não autorizado</h1>
      <p>Este usuário não possui um vínculo ativo com o perfil ou setor solicitado.</p>
      <a href={`/${slug}/portal`}>Ir para minha área</a>
    </main>
  );
}
