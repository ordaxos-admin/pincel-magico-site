import type { ReactNode } from "react";
import { Icon, type IconName } from "@/components/icon";
import { SCHOOL_PROFILE } from "@/lib/school-profile";
import styles from "./portal-status.module.css";

type Props = {
  schoolSlug: string;
  icon: IconName;
  tone?: "brand" | "warning" | "danger";
  eyebrow?: string;
  title: string;
  wide?: boolean;
  children?: ReactNode;
  actions?: ReactNode;
};

/** Moldura única das páginas de acesso do portal: login, seleção de área e avisos. */
export default function PortalStatus({ schoolSlug, icon, tone = "brand", eyebrow, title, wide = false, children, actions }: Props) {
  return (
    <div className={styles.page}>
      <header className={styles.top}>
        <a href={`/${schoolSlug}`} className={styles.brand} aria-label={`${SCHOOL_PROFILE.name}, voltar ao site`}>
          <img src={SCHOOL_PROFILE.logo.src} alt={SCHOOL_PROFILE.name} width={SCHOOL_PROFILE.logo.width} height={SCHOOL_PROFILE.logo.height} />
        </a>
        <a href={`/${schoolSlug}`} className={styles.back}>
          <Icon name="logout" size={17} /> Voltar ao site
        </a>
      </header>
      <main className={`${styles.card} ${wide ? styles.wide : ""}`}>
        <span className={styles.icon} data-tone={tone}><Icon name={icon} size={28} /></span>
        {eyebrow && <span className={styles.eyebrow}>{eyebrow}</span>}
        <h1>{title}</h1>
        <div className={styles.body}>{children}</div>
        {actions && <div className={styles.actions}>{actions}</div>}
      </main>
      <p className={styles.foot}>{SCHOOL_PROFILE.name} · {SCHOOL_PROFILE.phone.display}</p>
    </div>
  );
}
