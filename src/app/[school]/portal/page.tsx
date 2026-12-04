import { notFound, redirect } from "next/navigation";
import { getSchoolBySlug } from "@/lib/schools";
import { isSchoolDemoMode } from "@/lib/supabase/config";
import { getSchoolMembership } from "@/lib/supabase/school-access";
import { PORTAL_AREAS, PORTAL_GROUP_LABELS, getPortalAreaByRole, portalAreaHref, type PortalAreaGroup } from "@/lib/portal-areas";
import PortalStatus from "@/components/portal/portal-status";
import { Icon } from "@/components/icon";
import styles from "@/components/portal/portal-status.module.css";

type Props = { params: Promise<{ school: string }> };

export default async function SchoolPortalEntry({ params }: Props) {
  const { school: slug } = await params;
  if (!getSchoolBySlug(slug)) notFound();

  if (!isSchoolDemoMode()) {
    const membership = await getSchoolMembership(slug);
    if (!membership) redirect(`/${slug}/login`);
    redirect(portalAreaHref(slug, getPortalAreaByRole(membership.role).slug));
  }

  const groups = (Object.keys(PORTAL_GROUP_LABELS) as PortalAreaGroup[]).map((group) => ({
    group,
    areas: PORTAL_AREAS.filter((area) => area.group === group),
  }));

  return (
    <PortalStatus schoolSlug={slug} icon="grid" eyebrow="Portal escolar · demonstração" title="Escolha uma área para conhecer" wide>
      <p>
        Cada perfil vê somente o que precisa: estudantes, famílias, professores e equipe da escola. Os dados
        são fictícios e ficam salvos apenas neste navegador.
      </p>
      <div className={styles.groups}>
        {groups.map(({ group, areas }) => (
          <section key={group} aria-labelledby={`grupo-${group}`} style={{ padding: 0 }}>
            <h2 id={`grupo-${group}`} className={styles.groupTitle}>{PORTAL_GROUP_LABELS[group]}</h2>
            <div className={styles.areaGrid}>
              {areas.map((area) => (
                <a key={area.slug} href={portalAreaHref(slug, area.slug)} className={`${styles.areaCard} ${area.featured ? styles.areaFeatured : ""}`}>
                  <span className={styles.areaIcon}><Icon name={area.icon} size={24} /></span>
                  <strong>{area.name}</strong>
                  <small>{area.summary}</small>
                  <em>Entrar <Icon name="arrow" size={16} /></em>
                </a>
              ))}
            </div>
          </section>
        ))}
      </div>
    </PortalStatus>
  );
}
