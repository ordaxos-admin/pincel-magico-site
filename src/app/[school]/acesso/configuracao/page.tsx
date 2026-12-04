import { notFound } from "next/navigation";
import { getSchoolBySlug } from "@/lib/schools";
import PortalStatus from "@/components/portal/portal-status";
import styles from "@/components/portal/portal-status.module.css";

type Props = { params: Promise<{ school: string }> };

export default async function PortalConfigurationPage({ params }: Props) {
  const { school: slug } = await params;
  if (!getSchoolBySlug(slug)) notFound();

  return (
    <PortalStatus
      schoolSlug={slug}
      icon="clock"
      tone="warning"
      eyebrow="Portal escolar"
      title="Portal em configuração"
      actions={<a className={styles.secondary} href={`/${slug}`}>Voltar ao site da escola</a>}
    >
      <p>
        O acesso operacional está bloqueado porque a autenticação e a base oficial da escola ainda não foram
        conectadas.
      </p>
      <p>
        Nenhum dado de demonstração será apresentado como registro oficial. Solicite à direção a conclusão da
        configuração antes de utilizar o portal.
      </p>
    </PortalStatus>
  );
}
