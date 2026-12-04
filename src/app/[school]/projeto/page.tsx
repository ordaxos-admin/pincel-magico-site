import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import styles from "./projeto.module.css";
import { AudienceShowcase } from "./audience-showcase";
import { GrowthSimulator } from "./growth-simulator";
import { StickyCta } from "./sticky-cta";
import { Icon, type IconName } from "@/components/icon";
import { portalAreaHref } from "@/lib/portal-areas";
import { getSchoolBySlug } from "@/lib/schools";
import { SCHOOL_PROFILE } from "@/lib/school-profile";
import { formatCurrencyBR } from "@/lib/format";
import { initialOperationsData } from "@/lib/school-demo-defaults.mjs";
import { summarizeDelinquency } from "@/lib/school-collections.mjs";
import { summarizeAdmissions, summarizeVacancies } from "@/lib/school-admissions.mjs";

// Os números vêm da mesma base fictícia da demonstração (SSOT) e acompanham a data de hoje.
export const dynamic = "force-dynamic";

type PageProps = { params: Promise<{ school: string }> };

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { school: slug } = await params;
  const school = getSchoolBySlug(slug);
  if (!school) return {};
  return {
    title: `Portal escolar · proposta para ${school.name}`,
    description: "Famílias, alunos, professores e Direção conectados: pagamentos, matrículas, comunicação e gestão em um único portal.",
    robots: { index: false, follow: false },
  };
}

const TRUST: { icon: IconName; label: string }[] = [
  { icon: "clipboard", label: "Diário, notas, comunicados e matrículas" },
  { icon: "phone", label: "Funciona no celular, sem instalar nada" },
  { icon: "lock", label: "Cada pessoa vê só o que lhe cabe" },
];

const MODULES: { icon: IconName; title: string; text: string }[] = [
  { icon: "money", title: "Cobrança com régua", text: "Atrasos por faixa, lembretes no tom certo, promessas de pagamento e histórico de cada contato." },
  { icon: "receipt", title: "Pagamentos online", text: "PIX com QR Code, boleto e cartão no celular da família, com comprovante guardado." },
  { icon: "users", title: "Funil de matrículas", text: "Do primeiro contato à matrícula, com retorno do dia e vagas por turma à vista." },
  { icon: "megaphone", title: "Avisos com ciência", text: "Comunicados por turma, agenda de eventos e confirmação de leitura pelo responsável." },
  { icon: "folder", title: "Secretaria digital", text: "Pré-matrícula, checklist de documentos e ficha única do aluno com saúde e autorizações." },
  { icon: "calendar", title: "Rotina pedagógica", text: "Chamada, diário de aula, tarefas, materiais e boletim em um só lugar." },
];

const PAYMENT_METHODS: { icon: IconName; title: string; text: string; ready: string }[] = [
  { icon: "sparkle", title: "PIX", text: "QR Code e copia e cola, com valor e identificação da cobrança.", ready: "Com a chave da escola, funciona já na primeira semana." },
  { icon: "file", title: "Boleto", text: "Linha digitável e vencimento, para quem prefere pagar no banco.", ready: "Depende de um provedor ou banco que registre o boleto." },
  { icon: "lock", title: "Cartão", text: "Parcelamento em até 6x, digitado no ambiente seguro do provedor.", ready: "A escola nunca vê nem guarda os dados do cartão." },
];

const PAYMENT_FLOW: { icon: IconName; title: string; text: string }[] = [
  { icon: "family", title: "Família paga", text: "PIX, boleto ou cartão pelo celular" },
  { icon: "lock", title: "Provedor seguro", text: "Processa e protege os dados" },
  { icon: "building", title: "Conta da escola", text: "O dinheiro cai direto para a escola" },
  { icon: "check", title: "Baixa automática", text: "Mensalidade quitada no portal" },
];

const COMPARISON: { topic: string; before: string; after: string }[] = [
  { topic: "Cobrança", before: "Lista de atrasos montada à mão e contato quando alguém lembra.", after: "Régua automática por dias de atraso, com histórico e promessas de pagamento." },
  { topic: "Novas matrículas", before: "Interessados anotados em papel ou no celular de quem atendeu.", after: "Funil com próxima ação, retorno do dia e vagas por turma à vista." },
  { topic: "Recados para os pais", before: "Bilhetes na agenda e grupos de mensagem sem confirmação.", after: "Avisos por turma com ciência registrada e agenda de eventos." },
  { topic: "Passeios e formatura", before: "Autorizações em papel, dinheiro em envelope e listas em cadernos.", after: "Autorização e pagamento pelo celular, checklist da organização e lista de itens por família." },
  { topic: "Documentos e fichas", before: "Pastas físicas e dados espalhados.", after: "Checklist por aluno e ficha única, com acesso por perfil." },
  { topic: "Visão da Direção", before: "Números pedidos à equipe e conferidos em planilhas.", after: "Painel com ocupação, atrasos e matrículas atualizado na hora." },
];

const SECURITY: { icon: IconName; title: string; text: string }[] = [
  { icon: "lock", title: "Acesso por perfil", text: "Responsável vê só o próprio filho; docente, só as turmas dele; Financeiro, só o que é financeiro." },
  { icon: "clipboard", title: "Registro do que foi feito", text: "Ações importantes ficam registradas, para saber quem fez o quê e quando." },
  { icon: "info", title: "Pensado para a LGPD", text: "Autorização de uso de imagem, contatos de retirada e documentos com acesso restrito." },
];

const PHASES: { step: string; title: string; text: string }[] = [
  { step: "1", title: "Piloto interno", text: "Secretaria e Financeiro usam o portal com os dados reais da escola, com treinamento curto." },
  { step: "2", title: "Migração", text: "Alunos, responsáveis e cobranças em aberto passam para o novo cadastro, conferidos com a equipe." },
  { step: "3", title: "Famílias conectadas", text: "Responsáveis recebem acesso e passam a usar o portal no dia a dia." },
  { step: "4", title: "Pagamentos online", text: "PIX, boleto e cartão com confirmação automática, após escolher o provedor." },
];

const READY: string[] = [
  "Portais de Direção, Secretaria, Financeiro, Coordenação, Docente, Aluno e Família",
  "Painel de inadimplência com régua de cobrança e registro de contatos",
  "Funil de captação, retorno do dia e vagas por turma",
  "Eventos, passeios e formatura: autorização, pagamento, checklist e lista de itens",
  "Fluxo de pagamento por PIX, boleto e cartão (simulado)",
  "Avisos com ciência, agenda, frequência, diário e boletim",
];
const DECISIONS: string[] = [
  "Escolha do provedor de pagamentos",
  "Migração dos dados reais do sistema atual",
  "Quem terá acesso e com qual perfil",
  "Treinamento da equipe e comunicado às famílias",
];

const GROWTH: { icon: IconName; title: string; text: string }[] = [
  { icon: "clock", title: "Resposta rápida", text: "O retorno do dia lembra quem precisa de contato. Família respondida rápido visita e matricula mais." },
  { icon: "family", title: "Famílias que indicam", text: "Pais bem atendidos recomendam a escola para amigos e vizinhos." },
  { icon: "sparkle", title: "Imagem moderna", text: "Pagar pelo celular e acompanhar o filho mostram uma escola organizada, e isso pesa na escolha." },
  { icon: "check", title: "Menos desistência", text: "Cobrança gentil e comunicação clara evitam desencontros que levam à saída de alunos." },
];

const FAQ: { q: string; a: string }[] = [
  { q: "Quanto custa e como seria a contratação?", a: "Ainda não está definido. Valores, contrato e responsabilidades serão combinados com a Direção antes de qualquer implantação." },
  { q: "Os dados dos alunos ficam seguros?", a: "Cada perfil enxerga só o que precisa e as ações importantes ficam registradas. Dados reais só entram depois de a Direção autorizar a migração; a demonstração usa apenas dados fictícios." },
  { q: "Dá para trazer o que já existe no sistema atual?", a: "Está previsto na etapa 2: alunos, responsáveis e cobranças em aberto, conferidos junto com a equipe. O formato depende do que o sistema atual consegue exportar." },
  { q: "Os pais precisam instalar algum aplicativo?", a: "Não. O portal abre no navegador do celular, e a família pode salvar o atalho na tela inicial." },
  { q: "E as famílias que usam pouco a internet?", a: "A secretaria continua atendendo presencialmente e pode registrar pagamentos, documentos e recados em nome da família." },
  { q: "Por onde o dinheiro dos pagamentos passa?", a: "O desenho recomendado é o dinheiro cair direto na conta da escola, por meio de um provedor de pagamentos. Essa escolha será feita junto com a Direção." },
];

// Escala de severidade dos atrasos: do lembrete (amarelo) à negociação (vinho).
const SEVERITY = ["#F5C518", "#F0932B", "#E0482F", "#A50E26"];

const pct = (value: number) => `${String(value).replace(".", ",")}%`;

function SectionHead({ kicker, title, lead, id }: { kicker: string; title: string; lead?: string; id?: string }) {
  return (
    <div className={styles.sectionHead}>
      <p className={styles.kicker}>{kicker}</p>
      <h2 id={id}>{title}</h2>
      {lead ? <p className={styles.sectionLead}>{lead}</p> : null}
    </div>
  );
}

export default async function ProjectLandingPage({ params }: PageProps) {
  const { school: slug } = await params;
  const school = getSchoolBySlug(slug);
  if (!school) notFound();

  const today = new Date().toLocaleDateString("en-CA");
  const data = initialOperationsData;
  const delinquency = summarizeDelinquency(data.bills, today);
  const admissions = summarizeAdmissions(data.admissionLeads);
  const vacancies = summarizeVacancies(data.classes, data.students);
  const maxBucket = Math.max(1, ...delinquency.buckets.map((bucket: { amount: number }) => bucket.amount));
  const demoHref = portalAreaHref(slug, "gestao");
  const familyHref = portalAreaHref(slug, "responsavel");

  const mensalidades = data.bills.filter((bill: { category: string }) => bill.category === "Mensalidade");
  const ticket = Math.round(mensalidades.reduce((sum: number, bill: { amount: number }) => sum + bill.amount, 0) / Math.max(1, mensalidades.length));
  const sampleBill = mensalidades.find((bill: { status: string }) => bill.status === "Em aberto") ?? mensalidades[0];
  const sampleStudent = data.students.find((student: { id: number }) => student.id === sampleBill?.studentId);

  const funnel = admissions.funnel as { id: string; label: string; reached: number }[];
  const funnelMax = Math.max(1, ...funnel.map((step) => step.reached));
  const sources = (admissions.bySource as { source: string; total: number; conversion: number }[]).slice(0, 5);
  const sourceMax = Math.max(1, ...sources.map((row) => row.total));
  const bestSource = [...sources].sort((a, b) => b.conversion - a.conversion)[0];


  const stats: { icon: IconName; value: string; label: string }[] = [
    { icon: "students", value: String(data.students.length), label: "estudantes na demonstração" },
    { icon: "money", value: pct(delinquency.delinquencyRate), label: "de inadimplência acompanhada" },
    { icon: "family", value: String(admissions.open), label: "famílias em captação" },
    { icon: "grid", value: String(vacancies.classes.length), label: "turmas com ocupação acompanhada" },
  ];

  const portalLinks = {
    familia: familyHref,
    alunos: portalAreaHref(slug, "aluno"),
    professores: portalAreaHref(slug, "docente"),
    direcao: demoHref,
  };

  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <div className={styles.headerInner}>
          <Link href={`/${slug}`} className={styles.brand} aria-label={`Voltar ao site de ${school.name}`}>
            <img src={SCHOOL_PROFILE.logo.src} alt={SCHOOL_PROFILE.shortName} width={96} height={38} />
            <span>Portal escolar</span>
          </Link>
          <nav className={styles.nav} aria-label="Seções da proposta">
            <a href="#pessoas">Para quem</a>
            <a href="#crescimento">Mais alunos</a>
            <a href="#recursos">Recursos</a>
            <a href="#pagamentos">Pagamentos</a>
            <a href="#implantacao">Implantação</a>
            <a href="#duvidas">Dúvidas</a>
          </nav>
          <Link href={demoHref} className={styles.headerCta}>Ver demonstração</Link>
        </div>
      </header>

      <main>
        <section className={styles.hero}>
          <div className={styles.container}>
            <div className={styles.heroGrid}>
              <div className={styles.heroText}>
                <p className={styles.eyebrow}><Icon name="sparkle" size={14} /> Proposta para o {SCHOOL_PROFILE.shortName}</p>
                <h1>A escola inteira <span className={styles.hl}>em um só lugar</span> e mais famílias chegando</h1>
                <p className={styles.lead}>
                  Um portal para famílias, alunos, professores e Direção: rotina escolar, comunicação, matrículas e cobrança, tudo no celular.
                </p>
                <div className={styles.heroActions} id="hero-actions">
                  <Link href={demoHref} className={styles.primary}>Abrir a demonstração <Icon name="arrow" size={18} /></Link>
                  <a href="#pessoas" className={styles.ghost}>Ver os benefícios</a>
                </div>
                <ul className={styles.trust} aria-label="Principais pontos">
                  {TRUST.map((item) => (
                    <li key={item.label}><span><Icon name={item.icon} size={18} /></span>{item.label}</li>
                  ))}
                </ul>
              </div>

              <div className={styles.heroVisual}>
                <aside className={styles.preview} aria-label="Prévia do painel da Direção (dados fictícios)">
                  <div className={styles.previewBar}><i /><i /><i /><span>Direção e Gestão</span></div>
                  <div className={styles.previewBody}>
                    <div className={styles.previewKpis}>
                      <div><span>Valor vencido</span><strong>{formatCurrencyBR(delinquency.totalOverdue)}</strong></div>
                      <div><span>Inadimplência</span><strong>{pct(delinquency.delinquencyRate)}</strong></div>
                    </div>
                    <p className={styles.previewTitle}>Atrasos por faixa de dias</p>
                    <ul className={styles.bars}>
                      {delinquency.buckets.map((bucket: { id: string; label: string; amount: number }, index: number) => (
                        <li key={bucket.id}>
                          <span>{bucket.label}</span>
                          <b><em style={{ width: `${Math.max(4, Math.round((bucket.amount / maxBucket) * 100))}%`, background: SEVERITY[index] ?? SEVERITY[3] }} /></b>
                          <small>{formatCurrencyBR(bucket.amount)}</small>
                        </li>
                      ))}
                    </ul>
                  </div>
                </aside>
                <div className={`${styles.toast} ${styles.toastTop}`} aria-hidden="true">
                  <span className={styles.toastIcon}><Icon name="check" size={16} /></span>
                  <div><strong>PIX confirmado</strong><small>Mensalidade · {formatCurrencyBR(sampleBill?.amount ?? ticket)}</small></div>
                </div>
                <div className={`${styles.toast} ${styles.toastBottom}`} aria-hidden="true">
                  <span className={`${styles.toastIcon} ${styles.toastIconYellow}`}><Icon name="megaphone" size={16} /></span>
                  <div><strong>Aviso lido</strong><small>Reunião de pais · 3º ano</small></div>
                </div>
              </div>
            </div>

            <ul className={styles.stats} aria-label="Números da demonstração">
              {stats.map((item) => (
                <li key={item.label}>
                  <span className={styles.statIcon}><Icon name={item.icon} size={20} /></span>
                  <div><strong>{item.value}</strong><span>{item.label}</span></div>
                </li>
              ))}
            </ul>
            <p className={styles.footnote}>Números calculados a partir de dados fictícios da demonstração. Não representam a escola.</p>
          </div>
        </section>

        <section className={`${styles.section} ${styles.sectionTight}`} aria-labelledby="tour">
          <div className={styles.container}>
            <SectionHead id="tour" kicker="Comece por aqui" title="Veja o portal em 2 minutos" />
            <ol className={styles.tour}>
              <li><Link href={demoHref}><span className={styles.step}>1</span><div><strong>Painel da Direção</strong><p>Inadimplência, matrículas e vagas em uma tela.</p></div><Icon name="chevron" size={18} /></Link></li>
              <li><Link href={familyHref}><span className={styles.step}>2</span><div><strong>Visão da família</strong><p>Mensalidades, avisos e pagamento pelo celular.</p></div><Icon name="chevron" size={18} /></Link></li>
              <li><Link href="#pagamentos"><span className={styles.step}>3</span><div><strong>Como o dinheiro chega</strong><p>Meios de pagamento e o que a escola decide.</p></div><Icon name="chevron" size={18} /></Link></li>
            </ol>
          </div>
        </section>

        <section id="pessoas" className={`${styles.section} ${styles.tinted}`}>
          <div className={styles.container}>
            <SectionHead kicker="Para quem o portal trabalha" title="Benefícios para toda a comunidade escolar" lead="Escolha um perfil e veja como fica a tela dele. Os dados são fictícios." />
            <AudienceShowcase
              studentFirstName={String(sampleStudent?.name ?? "Clara").split(" ")[0]}
              billAmount={sampleBill?.amount ?? ticket}
              billDue={sampleBill?.due ?? today}
              buckets={delinquency.buckets}
              classes={vacancies.classes}
              links={portalLinks}
            />
          </div>
        </section>

        <section id="crescimento" className={styles.section}>
          <div className={styles.container}>
            <SectionHead kicker="Crescimento" title="Como o portal ajuda a ter mais alunos" lead="Nenhum interessado esquecido, famílias satisfeitas que indicam a escola e menos alunos saindo por desencontros." />
            <div className={styles.growthGrid}>
              <div className={styles.chartCard}>
                <div className={styles.chartHead}>
                  <h3>Funil de matrículas</h3>
                  <span className={styles.badge}>{pct(admissions.conversion)} de conversão</span>
                </div>
                <div className={styles.funnel} role="table" aria-label="Famílias por etapa do funil">
                  <div className={styles.funnelHead} role="row"><span role="columnheader">Etapa</span><span role="columnheader">Famílias</span><span role="columnheader">Avanço</span></div>
                  {funnel.map((step, index) => {
                    const previous = index > 0 ? funnel[index - 1].reached : 0;
                    const advance = previous ? Math.round((step.reached / previous) * 100) : null;
                    return (
                      <div key={step.id} className={styles.funnelRow} role="row">
                        <span role="cell">{step.label}</span>
                        <span role="cell" className={styles.funnelBar}>
                          <em style={{ width: `${Math.max(8, Math.round((step.reached / funnelMax) * 100))}%`, opacity: 1 - index * 0.14 }} />
                          <b>{step.reached}</b>
                        </span>
                        <span role="cell" className={styles.funnelAdv}>{advance === null ? "—" : `${advance}%`}</span>
                      </div>
                    );
                  })}
                </div>

                <div className={`${styles.chartHead} ${styles.chartHeadGap}`}>
                  <h3>De onde vêm as famílias</h3>
                </div>
                <ul className={styles.sources}>
                  {sources.map((row) => (
                    <li key={row.source}>
                      <span>{row.source}</span>
                      <b><em style={{ width: `${Math.round((row.total / sourceMax) * 100)}%` }} /></b>
                      <small>{row.total}</small>
                    </li>
                  ))}
                </ul>
                {bestSource && bestSource.conversion > 0 ? (
                  <p className={styles.insight}><Icon name="sparkle" size={16} /> <span><strong>{bestSource.source}</strong> é a origem que mais vira matrícula ({pct(bestSource.conversion)}).</span></p>
                ) : null}
              </div>

              <ul className={styles.levers}>
                {GROWTH.map((item) => (
                  <li key={item.title}>
                    <span className={styles.iconBox}><Icon name={item.icon} size={20} /></span>
                    <div><strong>{item.title}</strong><p>{item.text}</p></div>
                  </li>
                ))}
              </ul>
            </div>

            <div className={styles.simWrap}>
              <div className={styles.simHead}>
                <p className={styles.kickerLight}>Simulador</p>
                <h3>Quanto isso pode representar para a escola?</h3>
              </div>
              <GrowthSimulator ticket={ticket} overdueTotal={delinquency.totalOverdue} />
            </div>
          </div>
        </section>

        <section id="recursos" className={`${styles.section} ${styles.tinted}`}>
          <div className={styles.container}>
            <SectionHead kicker="Tudo incluído" title="Os recursos que sustentam a rotina" />
            <div className={styles.modules}>
              {MODULES.map((item) => (
                <article key={item.title} className={styles.module}>
                  <span className={styles.iconBox}><Icon name={item.icon} size={20} /></span>
                  <h3>{item.title}</h3>
                  <p>{item.text}</p>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section id="pagamentos" className={styles.section}>
          <div className={styles.container}>
            <SectionHead kicker="Pagamentos" title="PIX, boleto e cartão, sem a escola lidar com dados sensíveis" />
            <ol className={styles.flow} aria-label="Caminho de um pagamento">
              {PAYMENT_FLOW.map((item) => (
                <li key={item.title}>
                  <span className={styles.flowIcon}><Icon name={item.icon} size={22} /></span>
                  <strong>{item.title}</strong>
                  <small>{item.text}</small>
                </li>
              ))}
            </ol>
            <div className={styles.grid3}>
              {PAYMENT_METHODS.map((item) => (
                <article key={item.title} className={styles.card}>
                  <div className={styles.cardTitle}><span className={styles.iconBox}><Icon name={item.icon} size={20} /></span><h3>{item.title}</h3></div>
                  <p>{item.text}</p>
                  <p className={styles.note}>{item.ready}</p>
                </article>
              ))}
            </div>
            <p className={styles.footnote}>Na demonstração os pagamentos são simulados: nenhum dinheiro é movimentado e a chave PIX é fictícia.</p>
          </div>
        </section>

        <section className={`${styles.section} ${styles.tinted}`}>
          <div className={styles.container}>
            <SectionHead kicker="Antes e depois" title="Da rotina manual ao portal" />
            <div className={styles.compare} role="table" aria-label="Comparação entre a rotina manual e o portal">
              <div className={styles.compareHead} role="row"><span role="columnheader">Tema</span><span role="columnheader">Hoje</span><span role="columnheader">Com o portal</span></div>
              {COMPARISON.map((row) => (
                <div key={row.topic} className={styles.compareRow} role="row">
                  <strong role="cell">{row.topic}</strong>
                  <span role="cell" data-label="Hoje" className={styles.before}>{row.before}</span>
                  <span role="cell" data-label="Com o portal" className={styles.after}><Icon name="check" size={16} />{row.after}</span>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className={styles.section}>
          <div className={styles.container}>
            <SectionHead kicker="Segurança e privacidade" title="Dados de crianças pedem cuidado" />
            <div className={styles.grid3}>
              {SECURITY.map((item) => (
                <article key={item.title} className={styles.card}>
                  <div className={styles.cardTitle}><span className={styles.iconBox}><Icon name={item.icon} size={20} /></span><h3>{item.title}</h3></div>
                  <p>{item.text}</p>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section id="implantacao" className={`${styles.section} ${styles.tinted}`}>
          <div className={styles.container}>
            <SectionHead kicker="Como chegar lá" title="Implantação em quatro etapas" />
            <ol className={styles.phases}>
              {PHASES.map((phase) => (
                <li key={phase.step}>
                  <span className={styles.step}>{phase.step}</span>
                  <strong>{phase.title}</strong>
                  <p>{phase.text}</p>
                </li>
              ))}
            </ol>
            <div className={styles.twoCols}>
              <article className={styles.status}>
                <h3><Icon name="check" size={20} /> Pronto na demonstração</h3>
                <ul>{READY.map((item) => <li key={item}>{item}</li>)}</ul>
              </article>
              <article className={`${styles.status} ${styles.pending}`}>
                <h3><Icon name="alert" size={20} /> Decisões da escola</h3>
                <ul>{DECISIONS.map((item) => <li key={item}>{item}</li>)}</ul>
              </article>
            </div>
          </div>
        </section>

        <section id="duvidas" className={styles.section}>
          <div className={`${styles.container} ${styles.narrow}`}>
            <SectionHead kicker="Perguntas frequentes" title="O que a Direção costuma perguntar" />
            <div className={styles.faq}>
              {FAQ.map((item) => (
                <details key={item.q}>
                  <summary>{item.q}</summary>
                  <p>{item.a}</p>
                </details>
              ))}
            </div>
          </div>
        </section>

        <section className={styles.cta} id="cta">
          <div className={styles.container}>
            <h2>Veja o portal funcionando</h2>
            <p>Alunos, mensalidades, avisos e matrículas fictícios para navegar à vontade. Nada do que for feito ali afeta dados reais.</p>
            <div className={styles.heroActions}>
              <Link href={demoHref} className={styles.primaryLight}>Abrir como Direção <Icon name="arrow" size={18} /></Link>
              <Link href={familyHref} className={styles.ghostLight}>Ver como família</Link>
            </div>
          </div>
        </section>
      </main>

      <StickyCta href={demoHref} />
      <footer className={styles.footer}>
        <div className={styles.container}>
          <span>{school.name} · proposta de portal escolar</span>
          <span>Protótipo funcional com dados fictícios.</span>
        </div>
      </footer>
    </div>
  );
}
