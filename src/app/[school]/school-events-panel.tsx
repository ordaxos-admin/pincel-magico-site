"use client";

import { useMemo, useState, type FormEvent } from "react";
import ui from "@/components/portal/ui.module.css";
import styles from "./school-events-panel.module.css";
import { formatCurrencyBR, formatDateBR } from "@/lib/format";
import type { SchoolEventAuthorization, SchoolOperationsData, SchoolPlannedEvent, SchoolRole, SchoolStudent } from "@/lib/school-domain";
import {
  ALL_CLASSES_AUDIENCE,
  EVENT_AUTHORIZATIONS,
  SCHOOL_EVENT_KINDS,
  SCHOOL_EVENT_STATUSES,
  addChecklistItem,
  addEventItem,
  buildParticipantsCsv,
  claimEventItem,
  createSchoolEvent,
  getAuthorizationLabel,
  getEventKindLabel,
  getEventsForStudent,
  getItemClaimed,
  getParticipantBalance,
  registerParticipantPayment,
  releaseEventItem,
  setEventStatus,
  setParticipantAuthorization,
  summarizeEvent,
  summarizeEventsOverview,
  toggleChecklistItem,
} from "@/lib/school-events.mjs";

type Props = {
  role: SchoolRole;
  data: SchoolOperationsData;
  viewerStudent?: SchoolStudent;
  onPatch: (patch: Partial<SchoolOperationsData>) => void;
};

const localToday = () => new Date().toLocaleDateString("en-CA");
const AUTH_TONE: Record<string, string> = { authorized: "success", declined: "danger", pending: "warning" };

function whenLabel(days: number | null, status: string) {
  if (status === "Cancelado") return "Cancelado";
  if (status === "Concluído") return "Realizado";
  if (days === null) return "";
  if (days < 0) return "Já passou";
  if (days === 0) return "É hoje";
  if (days === 1) return "Amanhã";
  return `Em ${days} dias`;
}

export default function SchoolEventsPanel({ role, data, viewerStudent, onPatch }: Props) {
  const guardianMode = role === "guardian";
  const canManage = (["school_admin", "secretary", "coordinator"] as string[]).includes(role);
  const today = localToday();
  const events = data.schoolEvents as readonly SchoolPlannedEvent[];
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [feedback, setFeedback] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [task, setTask] = useState("");
  const [taskOwner, setTaskOwner] = useState("");
  const [itemText, setItemText] = useState("");
  const [itemQty, setItemQty] = useState("1");
  const [claimQty, setClaimQty] = useState<Record<number, string>>({});
  const [draft, setDraft] = useState({ title: "", kind: "passeio", date: "", time: "", place: "", audience: ALL_CLASSES_AUDIENCE, cost: "", deadline: "", responsible: "" });

  const audiences = useMemo(() => Array.from(new Set(data.students.map((student) => student.className))).sort((a, b) => a.localeCompare(b, "pt-BR")), [data.students]);
  const visible = useMemo(
    () => (guardianMode ? (getEventsForStudent(events, viewerStudent) as SchoolPlannedEvent[]) : [...events].sort((a, b) => a.date.localeCompare(b.date) || a.id - b.id)),
    [events, guardianMode, viewerStudent],
  );
  const overview = useMemo(() => summarizeEventsOverview(events, today), [events, today]);
  const selected = visible.find((event) => event.id === selectedId) ?? null;
  const studentsById = useMemo(() => new Map(data.students.map((student) => [student.id, student])), [data.students]);

  function save(next: SchoolPlannedEvent[], message: string) {
    onPatch({ schoolEvents: next });
    setFeedback(message);
  }
  function attempt(run: () => SchoolPlannedEvent[], message: string, failure = "Não foi possível concluir esta ação.") {
    try { save(run(), message); } catch { setFeedback(failure); }
  }
  const list = events as SchoolPlannedEvent[];

  function submitEvent(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    try {
      const nextId = list.reduce((max, item) => Math.max(max, item.id), 0) + 1;
      const next = createSchoolEvent(list, {
        id: nextId, kind: draft.kind, title: draft.title, date: draft.date, time: draft.time, place: draft.place,
        audience: draft.audience, costPerStudent: draft.cost ? Number(draft.cost.replace(",", ".")) : 0,
        deadline: draft.deadline || null, responsible: draft.responsible, requiresAuthorization: true,
      }, data.students, audiences, today) as SchoolPlannedEvent[];
      save(next, `${draft.title.trim()} criado. Já aparece para as famílias da turma.`);
      setSelectedId(nextId);
      setShowForm(false);
      setDraft({ title: "", kind: "passeio", date: "", time: "", place: "", audience: ALL_CLASSES_AUDIENCE, cost: "", deadline: "", responsible: "" });
    } catch {
      setFeedback("Confira título, data (hoje ou depois), valor e prazo antes de criar.");
    }
  }

  function exportCsv(event: SchoolPlannedEvent) {
    const csv = buildParticipantsCsv(event, data.students) as string;
    const blob = new Blob(["﻿" + csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `lista-${event.kind}-${event.date}.csv`;
    link.click();
    URL.revokeObjectURL(url);
    setFeedback("Lista baixada. Abre direto no Excel.");
  }

  function renderCard(event: SchoolPlannedEvent) {
    const summary = summarizeEvent(event, today);
    const mine = guardianMode && viewerStudent ? event.participants.find((item) => item.studentId === viewerStudent.id) : undefined;
    const progress = guardianMode ? null : summary.eligible ? Math.round(((summary.authorized + summary.declined) / summary.eligible) * 100) : 0;
    return (
      <li key={event.id}>
        <article className={styles.card} data-kind={event.kind} aria-current={selectedId === event.id}>
          <div className={styles.cardTop}>
            <span className={styles.kind}>{getEventKindLabel(event.kind)}</span>
            <span className={ui.pill} data-tone={event.status === "Cancelado" ? "danger" : event.status === "Concluído" ? "neutral" : "info"}>{whenLabel(summary.daysUntil, event.status)}</span>
          </div>
          <h4>{event.title}</h4>
          <ul className={styles.meta}>
            <li><b>{formatDateBR(event.date)}</b>{event.time ? ` às ${event.time}` : ""}</li>
            {event.place && <li>{event.place}</li>}
            <li>{event.audience}{event.costPerStudent > 0 ? ` · ${formatCurrencyBR(event.costPerStudent)} por aluno` : " · sem custo"}</li>
          </ul>
          {guardianMode ? (
            mine && <span className={ui.pill} data-tone={AUTH_TONE[mine.authorization]}>{getAuthorizationLabel(mine.authorization)}</span>
          ) : (
            <div className={styles.progress}>
              <span>{summary.authorized} autorizadas · {summary.pending} aguardando · {summary.eligible} no total</span>
              <span className={styles.track}><span className={styles.fill} data-tone={summary.pending ? "warning" : undefined} style={{ ["--w" as string]: `${progress}%` }} /></span>
            </div>
          )}
          <button type="button" className={`${ui.secondaryButton} ${styles.openButton}`} onClick={() => setSelectedId(selectedId === event.id ? null : event.id)}>
            {selectedId === event.id ? "Fechar detalhes" : guardianMode ? "Ver e responder" : "Abrir organização"}
          </button>
        </article>
      </li>
    );
  }

  function renderGuardianDetail(event: SchoolPlannedEvent) {
    if (!viewerStudent) return null;
    const participant = event.participants.find((item) => item.studentId === viewerStudent.id);
    if (!participant) return <p className={styles.empty}>Este evento não inclui {viewerStudent.name}.</p>;
    const balance = getParticipantBalance(event, participant) as number;
    const closed = event.status === "Cancelado" || event.status === "Concluído";
    const answer = (value: SchoolEventAuthorization) =>
      attempt(() => setParticipantAuthorization(list, event.id, viewerStudent.id, value, today) as SchoolPlannedEvent[], value === "authorized" ? "Autorização registrada. A escola já foi avisada." : "Resposta registrada: não vai participar.", "Não é possível mudar a resposta depois do pagamento. Fale com a secretaria.");
    return (
      <div className={styles.guardianCard}>
        <p className={styles.notice}>{event.description}</p>
        {event.deadline && <p className={styles.notice}>Responda até <b>{formatDateBR(event.deadline)}</b>.</p>}
        <div className={styles.rowActions}>
          <span className={ui.pill} data-tone={AUTH_TONE[participant.authorization]}>{getAuthorizationLabel(participant.authorization)}</span>
          {!closed && participant.authorization !== "authorized" && <button type="button" className={ui.primaryButton} onClick={() => answer("authorized")}>Autorizar {viewerStudent.name.split(" ")[0]}</button>}
          {!closed && participant.authorization !== "declined" && participant.paid === 0 && <button type="button" className={ui.secondaryButton} onClick={() => answer("declined")}>Não vai participar</button>}
        </div>
        {event.costPerStudent > 0 && participant.authorization === "authorized" && (
          <div className={styles.rowActions}>
            <span className={styles.money}>{balance === 0 ? "Pago" : `Falta ${formatCurrencyBR(balance)}`}<small>valor total {formatCurrencyBR(event.costPerStudent)}</small></span>
            {balance > 0 && !closed && <button type="button" className={ui.primaryButton} onClick={() => attempt(() => registerParticipantPayment(list, event.id, viewerStudent.id, balance, today) as SchoolPlannedEvent[], "Pagamento de demonstração registrado.")}>Pagar (demonstração)</button>}
          </div>
        )}
        {event.items.length > 0 && (
          <div>
            <div className={styles.subhead}><h4>O que podemos levar</h4><span>Escolha o que a sua família leva</span></div>
            <ul className={styles.rows}>
              {event.items.map((item) => {
                const claimed = getItemClaimed(item) as number;
                const left = item.quantity - claimed;
                const mine = item.claims.find((claim) => claim.studentId === viewerStudent.id);
                return (
                  <li key={item.id} className={styles.item}>
                    <div className={styles.itemTop}><strong>{item.text}</strong><span>{claimed} de {item.quantity} garantidos</span></div>
                    {mine && <p className={styles.claims}>Sua família vai levar {mine.quantity}.</p>}
                    {!closed && (
                      <div className={styles.rowActions}>
                        {left > 0 && <>
                          <input className={`${styles.field} ${styles.qty}`} type="number" inputMode="numeric" min={1} max={left} aria-label={`Quantidade de ${item.text}`} value={claimQty[item.id] ?? "1"} onChange={(e) => setClaimQty((cur) => ({ ...cur, [item.id]: e.target.value }))} />
                          <button type="button" className={ui.smallButton} onClick={() => attempt(() => claimEventItem(list, event.id, item.id, viewerStudent.id, Number(claimQty[item.id] ?? 1)) as SchoolPlannedEvent[], `${item.text}: combinado!`, "Quantidade maior do que ainda falta.")}>Eu levo</button>
                        </>}
                        {mine && <button type="button" className={ui.smallButton} onClick={() => attempt(() => releaseEventItem(list, event.id, item.id, viewerStudent.id) as SchoolPlannedEvent[], "Combinado desfeito.")}>Desfazer</button>}
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          </div>
        )}
      </div>
    );
  }

  function renderStaffDetail(event: SchoolPlannedEvent) {
    const summary = summarizeEvent(event, today);
    const rows = event.participants
      .map((participant) => ({ participant, student: studentsById.get(participant.studentId) }))
      .filter((row): row is { participant: SchoolPlannedEvent["participants"][number]; student: SchoolStudent } => Boolean(row.student))
      .sort((a, b) => a.student.name.localeCompare(b.student.name, "pt-BR"));
    const closed = event.status === "Cancelado" || event.status === "Concluído";
    return (
      <div className={styles.detail}>
        <div className={styles.detailHead}>
          <div>
            <h3>{event.title}</h3>
            <p>{event.description || "Sem descrição."}{event.responsible ? ` Responsável: ${event.responsible}.` : ""}{event.deadline ? ` Prazo de resposta: ${formatDateBR(event.deadline)}${summary.deadlinePassed ? " (encerrado)" : ""}.` : ""}</p>
          </div>
          <div className={styles.controls}>
            <label>Situação
              <select className={styles.select} value={event.status} disabled={!canManage || event.status === "Concluído"} onChange={(e) => attempt(() => setEventStatus(list, event.id, e.target.value, today) as SchoolPlannedEvent[], `Situação: ${e.target.value}.`, "Só é possível concluir eventos que já aconteceram.")}>
                {SCHOOL_EVENT_STATUSES.map((status: string) => <option key={status}>{status}</option>)}
              </select>
            </label>
            <button type="button" className={ui.secondaryButton} onClick={() => exportCsv(event)}>Baixar lista (Excel)</button>
          </div>
        </div>

        <section className={ui.stats} aria-label="Resumo do evento">
          <article><span>Autorizações</span><strong>{summary.authorized}/{summary.eligible}</strong><small>{summary.pending} aguardando · {summary.declined} não vão</small></article>
          <article><span>Arrecadado</span><strong>{formatCurrencyBR(summary.collected)}</strong><small>previsto {formatCurrencyBR(summary.expected)}</small></article>
          <article><span>Em aberto</span><strong>{formatCurrencyBR(summary.outstanding)}</strong><small>{summary.paidCount} família(s) em dia</small></article>
          <article><span>Organização</span><strong>{summary.checklistDone}/{summary.checklistTotal}</strong><small>{summary.itemsClaimed}/{summary.itemsNeeded} itens garantidos</small></article>
        </section>

        <section>
          <div className={styles.subhead}><h4>Lista de alunos</h4><span>{rows.length} no público</span></div>
          <ul className={styles.rows}>
            {rows.map(({ participant, student }) => {
              const balance = getParticipantBalance(event, participant) as number;
              return (
                <li key={student.id} className={styles.row}>
                  <div className={styles.who}><strong>{student.name}</strong><small>{student.className}</small></div>
                  <div className={styles.rowActions}>
                    <span className={ui.pill} data-tone={AUTH_TONE[participant.authorization]}>{getAuthorizationLabel(participant.authorization)}</span>
                    {event.costPerStudent > 0 && participant.authorization === "authorized" && <span className={styles.money}>{balance === 0 ? "Pago" : `Falta ${formatCurrencyBR(balance)}`}</span>}
                  </div>
                  {canManage && !closed && (
                    <div className={styles.rowActions}>
                      <select className={styles.select} aria-label={`Autorização de ${student.name}`} value={participant.authorization} onChange={(e) => attempt(() => setParticipantAuthorization(list, event.id, student.id, e.target.value as SchoolEventAuthorization, today) as SchoolPlannedEvent[], `${student.name}: ${getAuthorizationLabel(e.target.value)}.`, "Estorne o pagamento antes de mudar a autorização.")}>
                        {EVENT_AUTHORIZATIONS.map((value: string) => <option key={value} value={value}>{getAuthorizationLabel(value)}</option>)}
                      </select>
                      {balance > 0 && <button type="button" className={ui.smallButton} onClick={() => attempt(() => registerParticipantPayment(list, event.id, student.id, balance, today) as SchoolPlannedEvent[], `Pagamento de ${student.name} registrado.`)}>Registrar pago</button>}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </section>

        <section>
          <div className={styles.subhead}><h4>Checklist de organização</h4><span>{summary.checklistDone} de {summary.checklistTotal} feitas</span></div>
          <ul className={styles.rows}>
            {event.checklist.map((item) => (
              <li key={item.id} className={styles.task} data-done={item.done}>
                <input id={`task-${event.id}-${item.id}`} type="checkbox" checked={item.done} disabled={!canManage} onChange={() => attempt(() => toggleChecklistItem(list, event.id, item.id) as SchoolPlannedEvent[], item.done ? "Tarefa reaberta." : "Tarefa concluída.")} />
                <label htmlFor={`task-${event.id}-${item.id}`}><span>{item.text}</span><small>{[item.owner, item.due ? `até ${formatDateBR(item.due)}` : ""].filter(Boolean).join(" · ") || "Sem responsável"}</small></label>
              </li>
            ))}
            {event.checklist.length === 0 && <li className={styles.empty}>Nenhuma tarefa ainda.</li>}
          </ul>
          {canManage && !closed && (
            <form className={styles.inline} onSubmit={(e) => { e.preventDefault(); attempt(() => addChecklistItem(list, event.id, { text: task, owner: taskOwner }) as SchoolPlannedEvent[], "Tarefa adicionada.", "Escreva a tarefa antes de adicionar."); setTask(""); }}>
              <input className={styles.field} value={task} onChange={(e) => setTask(e.target.value)} placeholder="Nova tarefa (ex.: contratar ônibus)" aria-label="Nova tarefa" />
              <input className={styles.field} value={taskOwner} onChange={(e) => setTaskOwner(e.target.value)} placeholder="Quem cuida" aria-label="Responsável pela tarefa" />
              <button className={ui.secondaryButton} type="submit">Adicionar tarefa</button>
            </form>
          )}
        </section>

        <section>
          <div className={styles.subhead}><h4>Lista de itens</h4><span>O que cada família vai levar</span></div>
          <ul className={styles.rows}>
            {event.items.map((item) => {
              const claimed = getItemClaimed(item) as number;
              return (
                <li key={item.id} className={styles.item}>
                  <div className={styles.itemTop}><strong>{item.text}</strong><span>{claimed} de {item.quantity} garantidos</span></div>
                  <span className={styles.track}><span className={styles.fill} data-tone={claimed >= item.quantity ? undefined : "warning"} style={{ ["--w" as string]: `${Math.min(100, Math.round((claimed / item.quantity) * 100))}%` }} /></span>
                  {item.claims.length > 0 && <p className={styles.claims}>{item.claims.map((claim) => `${studentsById.get(claim.studentId)?.name.split(" ")[0] ?? "Família"} (${claim.quantity})`).join(" · ")}</p>}
                </li>
              );
            })}
            {event.items.length === 0 && <li className={styles.empty}>Nenhum item pedido às famílias.</li>}
          </ul>
          {canManage && !closed && (
            <form className={styles.inline} onSubmit={(e) => { e.preventDefault(); attempt(() => addEventItem(list, event.id, { text: itemText, quantity: Number(itemQty) }) as SchoolPlannedEvent[], "Item adicionado.", "Informe o item e uma quantidade entre 1 e 999."); setItemText(""); setItemQty("1"); }}>
              <input className={styles.field} value={itemText} onChange={(e) => setItemText(e.target.value)} placeholder="Item (ex.: refrigerante 2L)" aria-label="Novo item" />
              <input className={`${styles.field} ${styles.qty}`} type="number" inputMode="numeric" min={1} max={999} value={itemQty} onChange={(e) => setItemQty(e.target.value)} aria-label="Quantidade" />
              <button className={ui.secondaryButton} type="submit">Adicionar item</button>
            </form>
          )}
        </section>
      </div>
    );
  }

  return (
    <>
      {!guardianMode && (
        <section className={ui.stats} aria-label="Indicadores de eventos">
          <article><span>Próximos eventos</span><strong>{overview.upcoming}</strong><small>passeios, formaturas e festas</small></article>
          <article><span>Autorizações pendentes</span><strong>{overview.pendingAuthorizations}</strong><small>famílias ainda sem resposta</small></article>
          <article><span>Arrecadado</span><strong>{formatCurrencyBR(overview.collected)}</strong><small>nos próximos eventos</small></article>
          <article><span>Em aberto</span><strong>{formatCurrencyBR(overview.outstanding)}</strong><small>de famílias que já autorizaram</small></article>
        </section>
      )}

      {feedback && <p className={ui.liveNotice} role="status">{feedback}</p>}

      <section className={ui.panel}>
        <div className={ui.panelHead}>
          <div><h3>{guardianMode ? `Eventos de ${viewerStudent?.name.split(" ")[0] ?? "seu filho"}` : "Eventos, passeios e formatura"}</h3><p>{guardianMode ? "Autorize, pague e combine o que levar, tudo pelo celular." : "Datas, autorizações, pagamentos, tarefas e listas num só lugar."}</p></div>
          {canManage && <button type="button" className={ui.primaryButton} onClick={() => setShowForm((value) => !value)} aria-expanded={showForm}>{showForm ? "Fechar" : "Novo evento"}</button>}
        </div>

        {canManage && showForm && (
          <form className={ui.form} onSubmit={submitEvent}>
            <label>Título<input className={styles.field} required value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} placeholder="Ex.: Passeio ao zoológico" /></label>
            <label>Tipo<select className={styles.select} value={draft.kind} onChange={(e) => setDraft({ ...draft, kind: e.target.value })}>{SCHOOL_EVENT_KINDS.map((kind: { id: string; label: string }) => <option key={kind.id} value={kind.id}>{kind.label}</option>)}</select></label>
            <label>Data<input className={styles.field} required type="date" min={today} value={draft.date} onChange={(e) => setDraft({ ...draft, date: e.target.value })} /></label>
            <label>Horário<input className={styles.field} type="time" value={draft.time} onChange={(e) => setDraft({ ...draft, time: e.target.value })} /></label>
            <label>Local<input className={styles.field} value={draft.place} onChange={(e) => setDraft({ ...draft, place: e.target.value })} /></label>
            <label>Público<select className={styles.select} value={draft.audience} onChange={(e) => setDraft({ ...draft, audience: e.target.value })}><option>{ALL_CLASSES_AUDIENCE}</option>{audiences.map((name) => <option key={name}>{name}</option>)}</select></label>
            <label>Valor por aluno (R$)<input className={styles.field} inputMode="decimal" value={draft.cost} onChange={(e) => setDraft({ ...draft, cost: e.target.value })} placeholder="0,00" /></label>
            <label>Responder até<input className={styles.field} type="date" min={today} max={draft.date || undefined} value={draft.deadline} onChange={(e) => setDraft({ ...draft, deadline: e.target.value })} /></label>
            <label>Responsável na escola<input className={styles.field} value={draft.responsible} onChange={(e) => setDraft({ ...draft, responsible: e.target.value })} /></label>
            <button type="submit" className={ui.primaryButton}>Criar evento</button>
          </form>
        )}

        {visible.length === 0 ? <p className={styles.empty}>Nenhum evento para mostrar.</p> : <ul className={styles.cards} style={{ listStyle: "none", margin: 0, padding: 0 }}>{visible.map(renderCard)}</ul>}
      </section>

      {selected && <section className={ui.panel} aria-label={`Detalhes de ${selected.title}`}>{guardianMode ? renderGuardianDetail(selected) : renderStaffDetail(selected)}</section>}
    </>
  );
}
