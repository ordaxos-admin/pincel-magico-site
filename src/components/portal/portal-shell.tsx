"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { Icon, type IconName } from "@/components/icon";
import { SCHOOL_PROFILE } from "@/lib/school-profile";
import {
  PORTAL_AREAS,
  PORTAL_GROUP_LABELS,
  getPortalArea,
  portalAreaHref,
  type PortalArea,
  type PortalAreaGroup,
  type PortalAreaSlug,
} from "@/lib/portal-areas";
import styles from "./portal-shell.module.css";

export type PortalNavItem = Readonly<{
  id: string;
  label: string;
  icon: IconName;
  href?: string;
  badge?: number;
}>;

export type PortalUser = Readonly<{ name: string; detail: string; initials: string }>;

type Props = {
  schoolSlug: string;
  area: PortalAreaSlug;
  user: PortalUser;
  nav: readonly PortalNavItem[];
  activeId?: string;
  onNavigate?: (id: string) => void;
  title: string;
  description?: string;
  actions?: ReactNode;
  demo?: boolean;
  /** Áreas oferecidas no seletor "Trocar área". Padrão: todas na demonstração. */
  switchableAreas?: readonly PortalArea[];
  footer?: ReactNode;
  /** Sem cabeçalho de página: para módulos que já trazem o próprio título. */
  bare?: boolean;
  /** Ação de saída (sessão real). */
  signOutAction?: string;
  children: ReactNode;
};

export function initialsFrom(text: string): string {
  return text
    .split(/\s+/)
    .filter((word) => word.length > 2)
    .slice(0, 2)
    .map((word) => word[0]?.toLocaleUpperCase("pt-BR") ?? "")
    .join("");
}

export default function PortalShell({
  schoolSlug,
  area: areaSlug,
  user,
  nav,
  activeId,
  onNavigate,
  title,
  description,
  actions,
  demo = false,
  switchableAreas,
  footer,
  bare = false,
  signOutAction,
  children,
}: Props) {
  const area = getPortalArea(areaSlug) ?? PORTAL_AREAS[0];
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [today, setToday] = useState("");
  const switcherRef = useRef<HTMLDetailsElement>(null);
  const areas = switchableAreas ?? (demo ? PORTAL_AREAS : [area]);
  const activeItem = nav.find((item) => item.id === activeId);

  useEffect(() => {
    setToday(
      new Intl.DateTimeFormat("pt-BR", { weekday: "long", day: "2-digit", month: "long" }).format(new Date()),
    );
  }, []);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setDrawerOpen(false);
      if (switcherRef.current?.open) switcherRef.current.open = false;
    };
    const onClick = (event: MouseEvent) => {
      const switcher = switcherRef.current;
      if (switcher?.open && !switcher.contains(event.target as Node)) switcher.open = false;
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("click", onClick);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("click", onClick);
    };
  }, []);

  function select(item: PortalNavItem) {
    setDrawerOpen(false);
    if (item.href) return;
    onNavigate?.(item.id);
    document.getElementById("portal-conteudo")?.focus({ preventScroll: true });
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  const groups = (Object.keys(PORTAL_GROUP_LABELS) as PortalAreaGroup[])
    .map((group) => ({ group, items: areas.filter((item) => item.group === group) }))
    .filter((entry) => entry.items.length > 0);

  return (
    <div className={styles.shell}>
      <a className={styles.skip} href="#portal-conteudo">Pular para o conteúdo</a>

      <aside className={`${styles.sidebar} ${drawerOpen ? styles.sidebarOpen : ""}`} aria-label="Menu do portal">
        <div className={styles.sidebarTop}>
          <a className={styles.brand} href={`/${schoolSlug}`} aria-label={`${SCHOOL_PROFILE.name}, voltar ao site`}>
            <img src={SCHOOL_PROFILE.logo.src} alt={SCHOOL_PROFILE.name} width={SCHOOL_PROFILE.logo.width} height={SCHOOL_PROFILE.logo.height} />
          </a>
          <button type="button" className={styles.closeBtn} onClick={() => setDrawerOpen(false)} aria-label="Fechar menu">
            <Icon name="close" size={20} />
          </button>
        </div>

        <div className={styles.areaCard}>
          <span className={styles.areaIcon}><Icon name={area.icon} size={22} /></span>
          <span>
            <small>{area.eyebrow}</small>
            <strong>{area.name}</strong>
          </span>
        </div>

        <div className={styles.user}>
          <span className={styles.avatar} aria-hidden="true">{user.initials}</span>
          <span>
            <strong>{user.name}</strong>
            <small>{user.detail}</small>
          </span>
        </div>

        <nav className={styles.nav} aria-label={`Seções de ${area.name}`}>
          {nav.map((item) => {
            const active = item.id === activeId;
            const content = (
              <>
                <Icon name={item.icon} size={19} />
                <span>{item.label}</span>
                {item.badge ? <em className={styles.badge}>{item.badge}</em> : null}
              </>
            );
            return item.href ? (
              <a key={item.id} href={item.href} className={active ? styles.navActive : styles.navItem} aria-current={active ? "page" : undefined}>
                {content}
              </a>
            ) : (
              <button key={item.id} type="button" className={active ? styles.navActive : styles.navItem} aria-current={active ? "page" : undefined} onClick={() => select(item)}>
                {content}
              </button>
            );
          })}
        </nav>

        <div className={styles.sideFoot}>
          {demo && (
            <p className={styles.sideDemo}>
              <Icon name="info" size={16} /> Protótipo com dados fictícios, salvos só neste navegador.
            </p>
          )}
          {signOutAction && (
            <form action={signOutAction} method="post">
              <button type="submit" className={styles.backLink}><Icon name="lock" size={17} /> Sair do portal</button>
            </form>
          )}
          {demo && (
            <a href={`/${schoolSlug}/projeto`} className={styles.backLink}>
              <Icon name="sparkle" size={17} /> Ver a proposta do projeto
            </a>
          )}
          <a href={`/${schoolSlug}`} className={styles.backLink}>
            <Icon name="logout" size={17} /> Voltar ao site da escola
          </a>
        </div>
      </aside>

      {drawerOpen && <button type="button" className={styles.overlay} aria-label="Fechar menu" onClick={() => setDrawerOpen(false)} />}

      <div className={styles.main}>
        <div className={styles.topbar}>
          <button type="button" className={styles.menuBtn} onClick={() => setDrawerOpen(true)} aria-label="Abrir menu do portal" aria-expanded={drawerOpen}>
            <Icon name="menu" size={21} />
          </button>
          <div className={styles.crumbs}>
            <span className={styles.crumbArea}>{area.name}</span>
            {activeItem && (
              <>
                <Icon name="chevron" size={15} className={styles.crumbSep} />
                <strong>{activeItem.label}</strong>
              </>
            )}
          </div>
          <div className={styles.topRight}>
            {today && <span className={styles.date}><Icon name="calendar" size={15} /> {today}</span>}
            {demo && <span className={styles.demoBadge}>Demonstração</span>}
            {areas.length > 1 && (
              <details className={styles.switcher} ref={switcherRef}>
                <summary>
                  <Icon name="swap" size={17} /> <span>Trocar área</span>
                </summary>
                <div className={styles.switcherPanel}>
                  {groups.map(({ group, items }) => (
                    <div key={group}>
                      <p className={styles.switcherGroup}>{PORTAL_GROUP_LABELS[group]}</p>
                      {items.map((item) => (
                        <a
                          key={item.slug}
                          href={portalAreaHref(schoolSlug, item.slug)}
                          className={item.slug === area.slug ? styles.switcherCurrent : styles.switcherItem}
                          aria-current={item.slug === area.slug ? "page" : undefined}
                        >
                          <span className={styles.switcherIcon}><Icon name={item.icon} size={18} /></span>
                          <span>
                            <strong>{item.name}</strong>
                            <small>{item.summary}</small>
                          </span>
                        </a>
                      ))}
                    </div>
                  ))}
                  <a className={styles.switcherAll} href={`/${schoolSlug}/portal`}>
                    <Icon name="grid" size={16} /> Ver todas as áreas
                  </a>
                </div>
              </details>
            )}
          </div>
        </div>

        <main className={styles.content} id="portal-conteudo" tabIndex={-1}>
          {!bare && <div className={styles.pageHead}>
            <div>
              <span className={styles.eyebrow}>{area.eyebrow}</span>
              <h1>{title}</h1>
              {description && <p>{description}</p>}
            </div>
            {actions && <div className={styles.pageActions}>{actions}</div>}
          </div>}

          {demo && (
            <div className={styles.demoBanner} role="note">
              <Icon name="info" size={18} />
              <p>
                <strong>Demonstração.</strong> Dados fictícios, salvos só neste navegador. Não informe dados reais.
              </p>
            </div>
          )}

          {children}

          <div className={styles.footer}>
            {footer ?? <span>{SCHOOL_PROFILE.name}</span>}
          </div>
        </main>
      </div>
    </div>
  );
}
