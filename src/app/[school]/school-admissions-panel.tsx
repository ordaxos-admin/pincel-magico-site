"use client";

import { useMemo, useState, type FormEvent } from "react";
import ui from "@/components/portal/ui.module.css";
import styles from "./school-growth-panels.module.css";
import { formatDateBR } from "@/lib/format";
import type { SchoolAdmissionLead, SchoolOperationsData, SchoolRole } from "@/lib/school-domain";
import {
  ADMISSION_LOST_REASONS,
  ADMISSION_SEGMENTS,
  ADMISSION_SOURCES,
  ADMISSION_STAGES,
  createAdmissionLead,
  getAdmissionStageLabel,
  getFollowUpQueue,
  mergeDemoAdmissionLeads,
  moveAdmissionLead,
  summarizeAdmissions,
  summarizeVacancies,
} from "@/lib/school-admissions.mjs";

type Props = {
  role: SchoolRole;
  data: SchoolOperationsData;
  onPatch: (patch: Partial<SchoolOperationsData>) => void;
};

const localToday = () => new Date().toLocaleDateString("en-CA");
const STAGE_TONE: Record<string, string> = { contact: "info", visit_scheduled: "info", visit_done: "warning", preenrollment: "warning", enrolled: "success", lost: "danger" };
const NEXT_LABEL: Record<string, string> = {
  contact: "Agendar visita", visit_scheduled: "Visita realizada",
  visit_done: "Iniciar pré-matrícula", preenrollment: "Confirmar matrícula",
};
const NEXT_STAGE: Record<string, string> = {
  contact: "visit_scheduled", visit_scheduled: "visit_done", visit_done: "preenrollment", preenrollment: "enrolled",
};
const pct = (value: number) => String(value).replace(".", ",") + "%";

export default function SchoolAdmissionsPanel({ role, data, onPatch }: Props) {
  const canManage = role === "school_admin" || role === "secretary";
  const today = localToday();
  const [feedback, setFeedback] = useState("");
  const [visitFor, setVisitFor] = useState<number | null>(null);
  const [visitDate, setVisitDate] = useState(today);
  const [lostFor, setLostFor] = useState<number | null>(null);
  const [lostReason, setLostReason] = useState<string>(ADMISSION_LOST_REASONS[0]);
  const [family, setFamily] = useState("");
  const [child, setChild] = useState("");
  const [segment, setSegment] = useState<string>(ADMISSION_SEGMENTS[0]);
  const [source, setSource] = useState<string>(ADMISSION_SOURCES[0]);

  const leads = data.admissionLeads as readonly SchoolAdmissionLead[];
  const summary = useMemo(() => summarizeAdmissions(leads), [leads]);
  const queue = useMemo(() => getFollowUpQueue(leads, today), [leads, today]);
  const vacancies = useMemo(() => summarizeVacancies(data.classes, data.students), [data.classes, data.students]);
  const pendingEnrollments = data.enrollments.filter((item) => item.status !== "Matrícula confirmada").length;

  function save(next: SchoolAdmissionLead[], message: string) {
    onPatch({ admissionLeads: next });
    setFeedback(message);
  }

  function advance(lead: SchoolAdmissionLead, extra: Record<string, string> = {}) {
    const to = NEXT_STAGE[lead.stage];
    if (!to) return;
    try {
      save(moveAdmissionLead(leads, lead.id, to, today, extra) as SchoolAdmissionLead[], `${lead.familyName}: ${getAdmissionStageLabel(to)}.`);
      setVisitFor(null);
    } catch {
      setFeedback("Não foi possível avançar. Para agendar visita, escolha hoje ou uma data futura.");
    }
  }

  function markLost(lead: SchoolAdmissionLead) {
    try {
      save(moveAdmissionLead(leads, lead.id, "lost", today, { lostReason }) as SchoolAdmissionLead[], `${lead.familyName} marcada como perdida (${lostReason}).`);
      setLostFor(null);
    } catch {
      setFeedback("Não foi possível marcar como perdida.");
    }
  }

  function reopen(lead: SchoolAdmissionLead) {
    try {
      save(moveAdmissionLead(leads, lead.id, "contact", today) as SchoolAdmissionLead[], `${lead.familyName} reaberta como primeiro contato.`);
    } catch {
      setFeedback("Não foi possível reabrir.");
    }
  }

  function addLead(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    try {
      save(createAdmissionLead(leads, { id: Date.now(), familyName: family, childLabel: child, segment, source }, today) as SchoolAdmissionLead[], "Contato registrado no funil.");
      setFamily(""); setChild("");
    } catch {
      setFeedback("Preencha o nome da família e escolha etapa e origem.");
    }
  }

  const ordered = [...leads].sort((a, b) => {
    const order = (lead: SchoolAdmissionLead) => lead.stage === "lost" ? 99 : lead.stage === "enrolled" ? 98 : ADMISSION_STAGES.findIndex((s: { id: string }) => s.id === lead.stage);
    return order(a) - order(b) || String(b.updatedAt).localeCompare(String(a.updatedAt));
  });

  return (
    <>
      <section className={ui.stats} aria-label="Indicadores de captação">
        <article><span>Famílias em andamento</span><strong>{summary.open}</strong><small>de {summary.total} contato(s) registrados</small></article>
        <article><span>Foram conhecer a escola</span><strong>{pct(summary.visitRate)}</strong><small>dos contatos chegaram à visita</small></article>
        <article><span>Viraram matrícula</span><strong>{pct(summary.conversion)}</strong><small>{summary.enrolled} matrícula(s) a partir do funil</small></article>
        <article><span>Vagas abertas</span><strong>{vacancies.totalCapacity ? vacancies.totalVacancies : "—"}</strong><small>{vacancies.totalCapacity ? `${pct(vacancies.occupancyRate)} de ocupação (estudantes fictícios)` : "defina a capacidade das turmas"}</small></article>
      </section>

      <div className={styles.twoCol}>
        <section className={`${ui.panel} ${styles.box}`}>
          <div className={ui.panelHead}><div><h3>Funil de captação</h3><p>Onde as famílias estão e onde se perdem.</p></div></div>
          <ul className={styles.bars}>
            {summary.funnel.map((stage: { id: string; label: string; reached: number }) => (
              <li key={stage.id}>
                <span>{stage.label}</span>
                <span className={styles.track}><span className={styles.fill} data-tone={STAGE_TONE[stage.id]} style={{ ["--w" as string]: `${summary.total ? Math.round((stage.reached / summary.total) * 100) : 0}%` }} /></span>
                <span>{stage.reached}</span>
              </li>
            ))}
          </ul>
          {summary.lostByReason.length > 0 && <p className={styles.guide}>Perdidas: {summary.lostByReason.map((item: { reason: string; total: number }) => `${item.reason} (${item.total})`).join(" · ")}.</p>}
        </section>
        <section className={`${ui.panel} ${styles.box}`}>
          <div className={ui.panelHead}><div><h3>De onde vêm as famílias</h3><p>Invista onde dá resultado.</p></div></div>
          <ul className={styles.bars}>
            {summary.bySource.map((item: { source: string; total: number; enrolled: number; conversion: number }) => (
              <li key={item.source}>
                <span>{item.source}</span>
                <span className={styles.track}><span className={styles.fill} data-tone="info" style={{ ["--w" as string]: `${Math.round((item.total / Math.max(1, summary.total)) * 100)}%` }} /></span>
                <span>{item.total} · {item.enrolled} matrícula(s)</span>
              </li>
            ))}
            {summary.bySource.length === 0 && <li><span>Sem contatos registrados.</span></li>}
          </ul>
        </section>
      </div>

      {queue.length > 0 && (
        <section className={ui.panel}>
          <div className={ui.panelHead}><div><h3>Retornos para hoje</h3><p>Famílias que esperam uma resposta da escola.</p></div></div>
          <ul className={styles.history}>
            {queue.map((lead: SchoolAdmissionLead) => (
              <li key={lead.id}><strong>{lead.familyName}</strong> · {getAdmissionStageLabel(lead.stage)} · retorno previsto para {formatDateBR(lead.nextActionDate)}{lead.nextActionDate && lead.nextActionDate < today ? " (atrasado)" : ""}{lead.notes ? <><br />{lead.notes}</> : null}</li>
            ))}
          </ul>
        </section>
      )}

      <section className={ui.panel}>
        <div className={ui.panelHead}>
          <div><h3>Famílias interessadas</h3><p>Acompanhe cada família do primeiro contato até a pré-matrícula. A matrícula oficial continua na Secretaria ({pendingEnrollments} em andamento).</p></div>
          <button type="button" className={ui.secondaryButton} onClick={() => { onPatch({ admissionLeads: mergeDemoAdmissionLeads(leads, today) as SchoolAdmissionLead[] }); setFeedback("Cenário de exemplo carregado sem apagar seus dados."); }}>Carregar cenário de exemplo</button>
        </div>
        {feedback && <p className={ui.liveNotice} role="status">{feedback}</p>}
        <div className={ui.tableWrap}>
          <table>
            <thead><tr><th>Família</th><th>Interesse</th><th>Origem</th><th>Etapa</th><th>Próximo passo</th>{canManage && <th>Ação</th>}</tr></thead>
            <tbody>
              {ordered.map((lead: SchoolAdmissionLead) => (
                <tr key={lead.id}>
                  <td><strong>{lead.familyName}</strong><br /><small>{lead.childLabel}</small></td>
                  <td>{lead.segment}</td>
                  <td>{lead.source}</td>
                  <td><span className={ui.pill} data-tone={STAGE_TONE[lead.stage]}>{getAdmissionStageLabel(lead.stage)}</span>{lead.lostReason ? <><br /><small>{lead.lostReason}</small></> : null}</td>
                  <td>{lead.stage === "visit_scheduled" ? `Visita em ${formatDateBR(lead.visitDate)}` : lead.nextActionDate ? `Retorno em ${formatDateBR(lead.nextActionDate)}` : "—"}</td>
                  {canManage && <td>
                    {lead.stage === "lost" && <button type="button" className={ui.smallButton} onClick={() => reopen(lead)}>Reabrir</button>}
                    {lead.stage !== "lost" && lead.stage !== "enrolled" && visitFor !== lead.id && lostFor !== lead.id && (
                      <div className={styles.actionsRow}>
                        <button type="button" className={ui.smallButton} onClick={() => lead.stage === "contact" ? (setVisitFor(lead.id), setVisitDate(today)) : advance(lead)}>{NEXT_LABEL[lead.stage]}</button>
                        <button type="button" className={ui.smallButton} onClick={() => setLostFor(lead.id)}>Perdida</button>
                      </div>
                    )}
                    {visitFor === lead.id && (
                      <div className={styles.inlineForm}>
                        <input type="date" aria-label="Data da visita" min={today} value={visitDate} onChange={(event) => setVisitDate(event.target.value)} />
                        <button type="button" className={ui.smallButton} onClick={() => advance(lead, { visitDate })}>Confirmar</button>
                        <button type="button" className={ui.smallButton} onClick={() => setVisitFor(null)}>Cancelar</button>
                      </div>
                    )}
                    {lostFor === lead.id && (
                      <div className={styles.inlineForm}>
                        <select aria-label="Motivo da perda" value={lostReason} onChange={(event) => setLostReason(event.target.value)}>{ADMISSION_LOST_REASONS.map((reason: string) => <option key={reason}>{reason}</option>)}</select>
                        <button type="button" className={ui.smallButton} onClick={() => markLost(lead)}>Confirmar</button>
                        <button type="button" className={ui.smallButton} onClick={() => setLostFor(null)}>Cancelar</button>
                      </div>
                    )}
                  </td>}
                </tr>
              ))}
              {ordered.length === 0 && <tr><td colSpan={canManage ? 6 : 5}>Nenhuma família registrada.</td></tr>}
            </tbody>
          </table>
        </div>
      </section>

      {canManage && (
        <section className={ui.panel}>
          <div className={ui.panelHead}><div><h3>Registrar novo contato</h3><p>Use nomes fictícios na demonstração. Nenhum dado sai do navegador.</p></div></div>
          <form className={ui.form} onSubmit={addLead}>
            <label>Nome da família<input value={family} onChange={(event) => setFamily(event.target.value)} maxLength={120} required placeholder="Ex.: Família demonstração J" /></label>
            <label>Criança (idade ou série)<input value={child} onChange={(event) => setChild(event.target.value)} maxLength={120} placeholder="Ex.: Criança · 5 anos" /></label>
            <label>Interesse<select value={segment} onChange={(event) => setSegment(event.target.value)}>{ADMISSION_SEGMENTS.map((item: string) => <option key={item}>{item}</option>)}</select></label>
            <label>Como conheceu a escola<select value={source} onChange={(event) => setSource(event.target.value)}>{ADMISSION_SOURCES.map((item: string) => <option key={item}>{item}</option>)}</select></label>
            <button className={ui.primaryButton} type="submit">Adicionar ao funil</button>
          </form>
        </section>
      )}

      <section className={ui.panel}>
        <div className={ui.panelHead}><div><h3>Vagas por turma</h3><p>Ocupação atual frente à capacidade definida em Turmas. Na demonstração há poucos estudantes fictícios; depois da migração, os números refletem a escola real.</p></div></div>
        <div className={ui.tableWrap}>
          <table>
            <thead><tr><th>Turma</th><th>Etapa</th><th>Estudantes</th><th>Capacidade</th><th>Vagas</th><th>Ocupação</th></tr></thead>
            <tbody>
              {vacancies.classes.map((row: { id: number; name: string; stage: string; occupied: number; capacity: number | null; vacancies: number | null; occupancyRate: number | null }) => (
                <tr key={row.id}>
                  <td>{row.name}</td><td>{row.stage}</td><td>{row.occupied}</td>
                  <td>{row.capacity ?? "Defina em Turmas"}</td><td>{row.vacancies ?? "—"}</td>
                  <td>{row.occupancyRate === null ? "—" : <span className={styles.occupancy}><span className={styles.track}><span className={styles.fill} data-tone={row.occupancyRate >= 85 ? "danger" : row.occupancyRate >= 60 ? "warning" : "info"} style={{ ["--w" as string]: `${Math.min(100, row.occupancyRate)}%` }} /></span><span>{pct(row.occupancyRate)}</span></span>}</td>
                </tr>
              ))}
              {vacancies.classes.length === 0 && <tr><td colSpan={6}>Nenhuma turma ativa.</td></tr>}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}
