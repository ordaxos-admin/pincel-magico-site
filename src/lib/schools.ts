import { SCHOOL_PROFILE } from "./school-profile.ts";

export type SchoolTenant = Readonly<{
  slug: string;
  name: string;
  status: "pilot" | "active" | "inactive";
  description: string;
  locale: "pt-BR";
}>;

const schoolRegistry = new Map<string, SchoolTenant>([
  [SCHOOL_PROFILE.slug, Object.freeze({
    slug: SCHOOL_PROFILE.slug,
    name: SCHOOL_PROFILE.name,
    status: "pilot",
    description: SCHOOL_PROFILE.description,
    locale: "pt-BR",
  })],
]);

/** Temporary tenant repository until the canonical database and isolation policies are verified. */
export function getSchoolBySlug(slug: string): SchoolTenant | null {
  const normalizedSlug = slug.trim().toLowerCase();
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(normalizedSlug)) return null;
  const school = schoolRegistry.get(normalizedSlug);
  return school && school.status !== "inactive" ? school : null;
}
