import { notFound } from "next/navigation";
import { getSchoolBySlug } from "@/lib/schools";
import PortalStatus from "@/components/portal/portal-status";
import styles from "@/components/portal/portal-status.module.css";

type Props = { params: Promise<{ school: string }> };

export default async function AccessDeniedPage({ params }: Props) {
  const { school: slug } = await params;
  if (!getSchoolBySlug(slug)) notFound();

  return (
    <PortalStatus
      schoolSlug={slug}
      icon="alert"
      tone="danger"
      eyebrow="Portal escolar"
      title="Acesso não autorizado"
      actions={<a className={styles.primary} href={`/${slug}/portal`}>Ir para minha área</a>}
    >
      <p>Este usuário não possui um vínculo ativo com o perfil ou setor solicitado.</p>
    </PortalStatus>
  );
}
