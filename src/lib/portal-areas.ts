import type { SchoolRole } from "./school-domain.ts";
import type { IconName } from "./icon-paths.ts";

/**
 * Fonte única (SSOT) das áreas do portal escolar. Rotas, redirecionamento por
 * perfil, menu do site, seletor de áreas e cabeçalho dos portais leem este
 * registro. Para criar, renomear ou reordenar uma área, altere somente aqui.
 */
export type PortalAreaSlug =
  | "aluno"
  | "docente"
  | "responsavel"
  | "gestao"
  | "secretaria"
  | "coordenacao"
  | "financeiro"
  | "biblioteca"
  | "operacoes";

export type PortalAreaGroup = "comunidade" | "equipe";

export type PortalArea = Readonly<{
  slug: PortalAreaSlug;
  role: SchoolRole;
  name: string;
  eyebrow: string;
  summary: string;
  intro: string;
  icon: IconName;
  group: PortalAreaGroup;
  featured: boolean;
}>;

export const PORTAL_AREAS: readonly PortalArea[] = Object.freeze([
  {
    slug: "aluno", role: "student", name: "Portal do Aluno", eyebrow: "Espaço do estudante",
    summary: "Atividades, materiais, comunicados e calendário.",
    intro: "Acompanhe seus conteúdos, atividades e avisos da escola.",
    icon: "students", group: "comunidade", featured: true,
  },
  {
    slug: "docente", role: "teacher", name: "Portal do Docente", eyebrow: "Espaço do professor",
    summary: "Turmas, frequência, atividades, notas e comunicados.",
    intro: "Organize sua rotina e acompanhe as atividades das suas turmas.",
    icon: "board", group: "comunidade", featured: true,
  },
  {
    slug: "responsavel", role: "guardian", name: "Área da Família", eyebrow: "Espaço do responsável",
    summary: "Rotina escolar, boletim, mensalidades e mensagens.",
    intro: "Informações do estudante, rotina escolar e comunicação com a escola.",
    icon: "family", group: "comunidade", featured: false,
  },
  {
    slug: "gestao", role: "school_admin", name: "Direção e Gestão", eyebrow: "Administração escolar",
    summary: "Indicadores, equipe, turmas e gestão administrativa.",
    intro: "Indicadores, pessoas, estrutura e decisões administrativas.",
    icon: "building", group: "equipe", featured: false,
  },
  {
    slug: "secretaria", role: "secretary", name: "Secretaria Escolar", eyebrow: "Atendimento e registros",
    summary: "Matrículas, estudantes, documentos e atendimento.",
    intro: "Matrículas, cadastros, documentos e atendimento às famílias.",
    icon: "file", group: "equipe", featured: false,
  },
  {
    slug: "coordenacao", role: "coordinator", name: "Coordenação Pedagógica", eyebrow: "Gestão pedagógica",
    summary: "Turmas, frequência, planos e acompanhamento.",
    intro: "Turmas, frequência, planos de ensino e acompanhamento pedagógico.",
    icon: "chart", group: "equipe", featured: false,
  },
  {
    slug: "financeiro", role: "finance", name: "Financeiro Escolar", eyebrow: "Gestão financeira",
    summary: "Mensalidades, lançamentos e recebimentos.",
    intro: "Acompanhamento de lançamentos, recebimentos e relatórios financeiros.",
    icon: "money", group: "equipe", featured: false,
  },
  {
    slug: "biblioteca", role: "librarian", name: "Biblioteca Escolar", eyebrow: "Acervo e leitura",
    summary: "Acervo, empréstimos e devoluções.",
    intro: "Acervo, disponibilidade, empréstimos e devoluções.",
    icon: "library", group: "equipe", featured: false,
  },
  {
    slug: "operacoes", role: "operations", name: "Operações e Infraestrutura", eyebrow: "Patrimônio e ambientes",
    summary: "Patrimônio, equipamentos e manutenção.",
    intro: "Recursos, equipamentos, ambientes e manutenção preventiva.",
    icon: "tool", group: "equipe", featured: false,
  },
].map((area) => Object.freeze(area as PortalArea)));

export const PORTAL_GROUP_LABELS: Readonly<Record<PortalAreaGroup, string>> = Object.freeze({
  comunidade: "Comunidade escolar",
  equipe: "Equipe da escola",
});

export function getPortalArea(slug: string): PortalArea | null {
  return PORTAL_AREAS.find((area) => area.slug === slug) ?? null;
}

export function getPortalAreaByRole(role: SchoolRole): PortalArea {
  const area = PORTAL_AREAS.find((item) => item.role === role);
  if (!area) throw new Error(`Perfil sem área de portal: ${role}`);
  return area;
}

/** Áreas que um perfil pode abrir: a direção acessa todas; os demais, a própria. */
export function getAccessibleAreas(role: SchoolRole): readonly PortalArea[] {
  return role === "school_admin" ? PORTAL_AREAS : PORTAL_AREAS.filter((area) => area.role === role);
}

export function portalAreaHref(schoolSlug: string, slug: PortalAreaSlug): string {
  return `/${schoolSlug}/portal/${slug}`;
}
