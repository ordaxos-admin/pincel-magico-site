import type { ReactNode } from "react";
import PortalShell, { initialsFrom } from "./portal-shell";
import type { SchoolRole } from "@/lib/school-domain";
import { getAccessibleAreas, getPortalAreaByRole, portalAreaHref, type PortalAreaSlug } from "@/lib/portal-areas";

/** Casca do portal para sessões reais: menu com as áreas que o perfil pode abrir. */
export default function LivePortalFrame({
  schoolSlug,
  area,
  role,
  children,
}: {
  schoolSlug: string;
  area: PortalAreaSlug;
  role: SchoolRole;
  children: ReactNode;
}) {
  const accessible = getAccessibleAreas(role);
  const profile = getPortalAreaByRole(role);
  return (
    <PortalShell
      schoolSlug={schoolSlug}
      area={area}
      user={{ name: "Sessão ativa", detail: profile.name, initials: initialsFrom(profile.name) }}
      nav={accessible.map((item) => ({ id: item.slug, label: item.name, icon: item.icon, href: portalAreaHref(schoolSlug, item.slug) }))}
      activeId={area}
      title={profile.name}
      switchableAreas={accessible}
      signOutAction={`/${schoolSlug}/auth/signout`}
      bare
    >
      {children}
    </PortalShell>
  );
}
