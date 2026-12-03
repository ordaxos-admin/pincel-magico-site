export type SchoolTenant = Readonly<{
  slug: string;
  name: string;
  status: "pilot" | "active" | "inactive";
  description: string;
  locale: "pt-BR";
}>;

const schoolRegistry = new Map<string, SchoolTenant>([
  ["pincelmagico", Object.freeze({
    slug: "pincelmagico",
    name: "Centro Educacional Pincel M\u00e1gico",
    status: "pilot",
    description: "Educa\u00e7\u00e3o Infantil a partir do G2 e Ensino Fundamental do 1\u00ba ao 9\u00ba ano, em Chapada do Rio Vermelho, Salvador, Bahia.",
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
