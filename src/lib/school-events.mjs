/**
 * Eventos, passeios e formatura (demonstração).
 * Organiza o que a escola promove fora da sala de aula: data e local, valor por aluno,
 * autorização das famílias, pagamentos, checklist de organização e lista de itens
 * (o que cada família vai levar). Dados fictícios; nada sai do navegador.
 * Funções puras: recebem a lista atual e devolvem uma nova, sem alterar a original.
 */

export const SCHOOL_EVENT_KINDS = Object.freeze([
  { id: "passeio", label: "Passeio" },
  { id: "formatura", label: "Formatura" },
  { id: "festa", label: "Festa e comemoração" },
  { id: "evento", label: "Evento e apresentação" },
]);
export const SCHOOL_EVENT_STATUSES = Object.freeze(["Planejado", "Inscrições abertas", "Confirmado", "Concluído", "Cancelado"]);
export const EVENT_AUTHORIZATIONS = Object.freeze(["pending", "authorized", "declined"]);
export const ALL_CLASSES_AUDIENCE = "Todas as turmas";
export const MAX_EVENT_COST = 5000;

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const isPositiveInt = (value) => Number.isSafeInteger(value) && value > 0;
const cents = (value) => Math.round(value * 100) / 100;
const text = (value, max) => (typeof value === "string" ? value.trim().slice(0, max) : "");

export function getEventKindLabel(id) {
  return SCHOOL_EVENT_KINDS.find((kind) => kind.id === id)?.label ?? id;
}
export function getAuthorizationLabel(value) {
  return value === "authorized" ? "Autorizado" : value === "declined" ? "Não vai participar" : "Aguardando autorização";
}

export function addDaysIso(iso, days) {
  const [year, month, day] = iso.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day + days)).toISOString().slice(0, 10);
}
export function daysBetween(fromIso, toIso) {
  const parse = (iso) => { const [y, m, d] = iso.split("-").map(Number); return Date.UTC(y, m - 1, d); };
  return Math.round((parse(toIso) - parse(fromIso)) / 86400000);
}

function requireEvent(events, eventId) {
  if (!Array.isArray(events)) throw new TypeError("Events must be an array.");
  const event = events.find((item) => item?.id === eventId);
  if (!event) throw new Error("Event not found.");
  return event;
}
function replaceEvent(events, eventId, change) {
  return events.map((item) => (item.id === eventId ? change(item) : item));
}
function requireOpen(event) {
  if (event.status === "Cancelado" || event.status === "Concluído") throw new Error("This event is closed.");
}

/** Estudantes que fazem parte do público do evento. */
export function getEligibleStudents(event, students) {
  const list = Array.isArray(students) ? students : [];
  const active = list.filter((student) => student && student.status !== "Inativo" && student.status !== "Inativa");
  if (!event || event.audience === ALL_CLASSES_AUDIENCE) return active;
  return active.filter((student) => student.className === event.audience);
}

function newParticipant(studentId) {
  return { studentId, authorization: "pending", paid: 0, paidAt: null, updatedAt: null };
}

/** Garante uma linha de participante para cada estudante do público (não remove ninguém). */
export function syncEventParticipants(events, students) {
  return events.map((event) => {
    const known = new Set((event.participants ?? []).map((item) => item.studentId));
    const missing = getEligibleStudents(event, students).filter((student) => !known.has(student.id));
    if (missing.length === 0) return event;
    return { ...event, participants: [...(event.participants ?? []), ...missing.map((student) => newParticipant(student.id))] };
  });
}

export function createSchoolEvent(events, input, students, audiences, todayIso) {
  if (!Array.isArray(events)) throw new TypeError("Events must be an array.");
  if (!isPositiveInt(input?.id)) throw new TypeError("A valid event identifier is required.");
  if (events.some((item) => item?.id === input.id)) throw new Error("Event identifier already exists.");
  const title = text(input.title, 120);
  if (!title) throw new TypeError("The event title is required.");
  if (!SCHOOL_EVENT_KINDS.some((kind) => kind.id === input.kind)) throw new TypeError("A valid event kind is required.");
  if (!ISO_DATE.test(todayIso ?? "")) throw new TypeError("A valid current date is required.");
  if (!ISO_DATE.test(input.date ?? "") || input.date < todayIso) throw new TypeError("The event date must be today or later.");
  const time = TIME.test(input.time ?? "") ? input.time : "";
  const audience = input.audience === ALL_CLASSES_AUDIENCE || (Array.isArray(audiences) && audiences.includes(input.audience)) ? input.audience : null;
  if (!audience) throw new TypeError("A valid audience is required.");
  const cost = Number(input.costPerStudent ?? 0);
  if (!Number.isFinite(cost) || cost < 0 || cost > MAX_EVENT_COST) throw new TypeError("The cost must be between 0 and the maximum allowed.");
  const deadline = ISO_DATE.test(input.deadline ?? "") ? input.deadline : null;
  if (deadline && (deadline < todayIso || deadline > input.date)) throw new TypeError("The deadline must be between today and the event date.");
  const event = {
    id: input.id, kind: input.kind, title, date: input.date, time,
    place: text(input.place, 120), description: text(input.description, 500), audience,
    costPerStudent: cents(cost), deadline, requiresAuthorization: input.requiresAuthorization !== false,
    status: "Planejado", responsible: text(input.responsible, 80),
    participants: [], checklist: [], items: [],
  };
  return syncEventParticipants([...events, event], students);
}

export function setEventStatus(events, eventId, status, todayIso) {
  const event = requireEvent(events, eventId);
  if (!SCHOOL_EVENT_STATUSES.includes(status)) throw new TypeError("A valid status is required.");
  if (status === "Concluído" && !(event.date <= todayIso)) throw new Error("Only events that already happened can be concluded.");
  if (event.status === "Concluído" && status !== "Concluído") throw new Error("A concluded event cannot be reopened.");
  return replaceEvent(events, eventId, (item) => ({ ...item, status }));
}

export function setParticipantAuthorization(events, eventId, studentId, authorization, todayIso) {
  const event = requireEvent(events, eventId);
  requireOpen(event);
  if (!EVENT_AUTHORIZATIONS.includes(authorization)) throw new TypeError("A valid authorization is required.");
  const participant = (event.participants ?? []).find((item) => item.studentId === studentId);
  if (!participant) throw new Error("Participant not found.");
  if (authorization !== "authorized" && participant.paid > 0) throw new Error("Refund the payment before changing the authorization.");
  return replaceEvent(events, eventId, (item) => ({
    ...item,
    participants: item.participants.map((entry) => (entry.studentId === studentId ? { ...entry, authorization, updatedAt: todayIso } : entry)),
  }));
}

export function getParticipantBalance(event, participant) {
  if (!participant || participant.authorization !== "authorized") return 0;
  return Math.max(0, cents((event.costPerStudent ?? 0) - (participant.paid ?? 0)));
}

export function registerParticipantPayment(events, eventId, studentId, amount, todayIso) {
  const event = requireEvent(events, eventId);
  requireOpen(event);
  const participant = (event.participants ?? []).find((item) => item.studentId === studentId);
  if (!participant) throw new Error("Participant not found.");
  if (participant.authorization !== "authorized") throw new Error("Only authorized participants can pay.");
  const value = cents(Number(amount));
  if (!Number.isFinite(value) || value <= 0) throw new TypeError("A positive amount is required.");
  if (value > getParticipantBalance(event, participant)) throw new RangeError("The amount exceeds the balance.");
  return replaceEvent(events, eventId, (item) => ({
    ...item,
    participants: item.participants.map((entry) => (entry.studentId === studentId
      ? { ...entry, paid: cents(entry.paid + value), paidAt: todayIso, updatedAt: todayIso } : entry)),
  }));
}

export function addChecklistItem(events, eventId, input) {
  const event = requireEvent(events, eventId);
  requireOpen(event);
  const label = text(input?.text, 140);
  if (!label) throw new TypeError("The task text is required.");
  const id = (event.checklist ?? []).reduce((max, item) => Math.max(max, item.id), 0) + 1;
  const due = ISO_DATE.test(input?.due ?? "") ? input.due : null;
  return replaceEvent(events, eventId, (item) => ({ ...item, checklist: [...(item.checklist ?? []), { id, text: label, owner: text(input?.owner, 60), due, done: false }] }));
}
export function toggleChecklistItem(events, eventId, itemId) {
  const event = requireEvent(events, eventId);
  if (!(event.checklist ?? []).some((item) => item.id === itemId)) throw new Error("Task not found.");
  return replaceEvent(events, eventId, (item) => ({ ...item, checklist: item.checklist.map((task) => (task.id === itemId ? { ...task, done: !task.done } : task)) }));
}
export function removeChecklistItem(events, eventId, itemId) {
  const event = requireEvent(events, eventId);
  requireOpen(event);
  return replaceEvent(events, eventId, (item) => ({ ...item, checklist: (item.checklist ?? []).filter((task) => task.id !== itemId) }));
}

export function addEventItem(events, eventId, input) {
  const event = requireEvent(events, eventId);
  requireOpen(event);
  const label = text(input?.text, 100);
  const quantity = Number(input?.quantity);
  if (!label) throw new TypeError("The item name is required.");
  if (!Number.isSafeInteger(quantity) || quantity < 1 || quantity > 999) throw new TypeError("The quantity must be between 1 and 999.");
  const id = (event.items ?? []).reduce((max, item) => Math.max(max, item.id), 0) + 1;
  return replaceEvent(events, eventId, (item) => ({ ...item, items: [...(item.items ?? []), { id, text: label, quantity, claims: [] }] }));
}
export function getItemClaimed(item) {
  return (item.claims ?? []).reduce((sum, claim) => sum + claim.quantity, 0);
}
/** Uma família se compromete a levar `quantity` unidades; repetir soma à promessa anterior. */
export function claimEventItem(events, eventId, itemId, studentId, quantity) {
  const event = requireEvent(events, eventId);
  requireOpen(event);
  const target = (event.items ?? []).find((item) => item.id === itemId);
  if (!target) throw new Error("Item not found.");
  if (!(event.participants ?? []).some((item) => item.studentId === studentId)) throw new Error("Participant not found.");
  const amount = Number(quantity);
  if (!Number.isSafeInteger(amount) || amount < 1) throw new TypeError("A positive quantity is required.");
  if (amount > target.quantity - getItemClaimed(target)) throw new RangeError("The quantity exceeds what is still needed.");
  return replaceEvent(events, eventId, (item) => ({
    ...item,
    items: item.items.map((entry) => {
      if (entry.id !== itemId) return entry;
      const existing = entry.claims.find((claim) => claim.studentId === studentId);
      const claims = existing
        ? entry.claims.map((claim) => (claim.studentId === studentId ? { ...claim, quantity: claim.quantity + amount } : claim))
        : [...entry.claims, { studentId, quantity: amount }];
      return { ...entry, claims };
    }),
  }));
}
export function releaseEventItem(events, eventId, itemId, studentId) {
  const event = requireEvent(events, eventId);
  requireOpen(event);
  return replaceEvent(events, eventId, (item) => ({
    ...item,
    items: (item.items ?? []).map((entry) => (entry.id === itemId ? { ...entry, claims: entry.claims.filter((claim) => claim.studentId !== studentId) } : entry)),
  }));
}

export function summarizeEvent(event, todayIso) {
  const participants = event.participants ?? [];
  const authorized = participants.filter((item) => item.authorization === "authorized");
  const declined = participants.filter((item) => item.authorization === "declined").length;
  const pending = participants.length - authorized.length - declined;
  const cost = event.costPerStudent ?? 0;
  const expected = cents(authorized.length * cost);
  const collected = cents(participants.reduce((sum, item) => sum + (item.paid ?? 0), 0));
  const outstanding = cents(authorized.reduce((sum, item) => sum + getParticipantBalance(event, item), 0));
  const checklist = event.checklist ?? [];
  const items = event.items ?? [];
  const itemsNeeded = items.reduce((sum, item) => sum + item.quantity, 0);
  const itemsClaimed = items.reduce((sum, item) => sum + Math.min(item.quantity, getItemClaimed(item)), 0);
  const daysUntil = ISO_DATE.test(todayIso ?? "") ? daysBetween(todayIso, event.date) : null;
  return {
    eligible: participants.length, authorized: authorized.length, declined, pending,
    paidCount: authorized.filter((item) => getParticipantBalance(event, item) === 0).length,
    expected, collected, outstanding,
    checklistDone: checklist.filter((item) => item.done).length, checklistTotal: checklist.length,
    itemsNeeded, itemsClaimed,
    daysUntil,
    deadlinePassed: Boolean(event.deadline && todayIso && event.deadline < todayIso),
    isUpcoming: daysUntil !== null && daysUntil >= 0 && event.status !== "Cancelado" && event.status !== "Concluído",
  };
}

export function getUpcomingEvents(events, todayIso, limit = 5) {
  return [...events]
    .filter((event) => event.date >= todayIso && event.status !== "Cancelado" && event.status !== "Concluído")
    .sort((a, b) => a.date.localeCompare(b.date) || a.id - b.id)
    .slice(0, limit);
}

/** Visão da família: eventos do público do aluno, sem os cancelados. */
export function getEventsForStudent(events, student) {
  if (!student) return [];
  return events
    .filter((event) => event.status !== "Cancelado")
    .filter((event) => event.audience === ALL_CLASSES_AUDIENCE || event.audience === student.className)
    .sort((a, b) => a.date.localeCompare(b.date) || a.id - b.id);
}

export function summarizeEventsOverview(events, todayIso) {
  let upcoming = 0; let pending = 0; let outstanding = 0; let collected = 0;
  for (const event of events) {
    const summary = summarizeEvent(event, todayIso);
    if (!summary.isUpcoming) continue;
    upcoming += 1;
    if (event.requiresAuthorization) pending += summary.pending;
    outstanding += summary.outstanding;
    collected += summary.collected;
  }
  return { upcoming, pendingAuthorizations: pending, outstanding: cents(outstanding), collected: cents(collected) };
}

const csvCell = (value) => {
  const raw = String(value ?? "");
  // Evita que planilhas executem fórmulas a partir de nomes digitados.
  const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return /[";\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
};
const money = (value) => Number(value ?? 0).toFixed(2).replace(".", ",");
/** Lista de participantes para impressão ou planilha (ponto e vírgula, padrão do Excel em pt-BR). */
export function buildParticipantsCsv(event, students) {
  const byId = new Map((students ?? []).map((student) => [student.id, student]));
  const rows = [...(event.participants ?? [])]
    .map((participant) => ({ participant, student: byId.get(participant.studentId) }))
    .filter((row) => row.student)
    .sort((a, b) => a.student.name.localeCompare(b.student.name, "pt-BR"));
  const lines = [["Estudante", "Turma", "Autorização", "Valor", "Pago", "Saldo"].join(";")];
  for (const { participant, student } of rows) {
    lines.push([
      csvCell(student.name), csvCell(student.className), csvCell(getAuthorizationLabel(participant.authorization)),
      money(event.costPerStudent), money(participant.paid), money(getParticipantBalance(event, participant)),
    ].join(";"));
  }
  return lines.join("\r\n");
}

/** Cenário de exemplo, sempre relativo ao "hoje" para a demonstração não ficar velha. */
export function buildDemoSchoolEvents(todayIso, students) {
  const at = (offset) => addDaysIso(todayIso, offset);
  const seeds = [
    {
      id: 1, kind: "passeio", title: "Passeio ao museu de ciências", date: at(14), time: "08:00", place: "Museu de ciências (local de exemplo)",
      description: "Visita guiada com oficina de experimentos. Saída da escola às 8h e retorno às 12h.",
      audience: "3º ano · Turma A", costPerStudent: 35, deadline: at(7), requiresAuthorization: true, status: "Inscrições abertas", responsible: "Marina Costa",
      checklist: [
        ["Contratar o transporte", true, "Secretaria"], ["Confirmar horário e oficina com o museu", true, "Coordenação"],
        ["Reunir autorizações assinadas", false, "Secretaria"], ["Definir os acompanhantes da turma", false, "Marina Costa"], ["Avisar as famílias sobre lanche e água", false, "Secretaria"],
      ],
      items: [["Frutas para o lanche coletivo (porções)", 10], ["Garrafas de água de 500 ml", 12]],
    },
    {
      id: 2, kind: "formatura", title: "Formatura do 5º ano", date: at(40), time: "18:30", place: "Salão da escola (exemplo)",
      description: "Cerimônia de despedida da turma, com entrega de lembranças e recepção para as famílias.",
      audience: "5º ano · Turma B", costPerStudent: 120, deadline: at(25), requiresAuthorization: true, status: "Inscrições abertas", responsible: "Rafael Santos",
      checklist: [
        ["Definir data e local", true, "Direção"], ["Escolher as becas", true, "Comissão de pais"], ["Contratar fotógrafo", false, "Comissão de pais"],
        ["Imprimir convites", false, "Secretaria"], ["Ensaiar a entrada dos formandos", false, "Marina Costa"], ["Confirmar a lista de convidados", false, "Secretaria"],
      ],
      items: [["Docinhos para a recepção (cento)", 5], ["Lembrancinhas para os formandos", 30]],
    },
    {
      id: 3, kind: "festa", title: "Festa de encerramento do ano", date: at(12), time: "09:00", place: "Pátio da escola",
      description: "Manhã de confraternização com todas as turmas e as famílias.",
      audience: ALL_CLASSES_AUDIENCE, costPerStudent: 0, deadline: null, requiresAuthorization: false, status: "Confirmado", responsible: "Beatriz Alves",
      checklist: [
        ["Definir o cardápio", true, "Secretaria"], ["Organizar as apresentações das turmas", false, "Coordenação"], ["Montar a decoração", false, "Equipe de apoio"],
      ],
      items: [["Salgados (cento)", 4], ["Bolos", 6], ["Sucos e refrigerantes (litros)", 20]],
    },
    {
      id: 4, kind: "evento", title: "Feira de ciências", date: at(9), time: "14:00", place: "Sala 6 e corredor",
      description: "Os alunos apresentam experimentos para as famílias.",
      audience: "4º ano · Turma A", costPerStudent: 0, deadline: null, requiresAuthorization: false, status: "Confirmado", responsible: "Rafael Santos",
      checklist: [["Reservar mesas e cartazes", true, "Equipe de apoio"], ["Ensaiar as apresentações", false, "Docente"]],
      items: [["Cartolinas", 20], ["Materiais para experimentos (kits)", 8]],
    },
    {
      id: 5, kind: "passeio", title: "Piquenique no parque", date: at(20), time: "09:00", place: "Parque da cidade (local de exemplo)",
      description: "Manhã ao ar livre com brincadeiras e lanche coletivo.",
      audience: "G5 · Turma A", costPerStudent: 18, deadline: at(12), requiresAuthorization: true, status: "Planejado", responsible: "Patrícia Lemos",
      checklist: [["Escolher o local", true, "Coordenação"], ["Contratar o transporte", false, "Secretaria"]],
      items: [["Toalhas de piquenique", 6], ["Frutas picadas (porções)", 8]],
    },
  ];
  const events = seeds.map((seed) => ({
    id: seed.id, kind: seed.kind, title: seed.title, date: seed.date, time: seed.time, place: seed.place, description: seed.description,
    audience: seed.audience, costPerStudent: seed.costPerStudent, deadline: seed.deadline, requiresAuthorization: seed.requiresAuthorization,
    status: seed.status, responsible: seed.responsible, participants: [],
    checklist: seed.checklist.map(([label, done, owner], index) => ({ id: index + 1, text: label, owner, due: null, done })),
    items: seed.items.map(([label, quantity], index) => ({ id: index + 1, text: label, quantity, claims: [] })),
  }));
  return syncEventParticipants(events, students).map((event) => {
    // Distribuição determinística: a maioria autoriza, alguns ainda não responderam, um ou outro recusa.
    const participants = event.participants.map((participant) => {
      const key = participant.studentId;
      if (!event.requiresAuthorization) return { ...participant, authorization: "authorized" };
      if (key % 7 === 0) return { ...participant, authorization: "declined", updatedAt: todayIso };
      if (key % 3 === 0) return participant;
      const full = event.costPerStudent > 0 && key % 2 === 0;
      return { ...participant, authorization: "authorized", paid: full ? event.costPerStudent : 0, paidAt: full ? todayIso : null, updatedAt: todayIso };
    });
    const authorizedIds = participants.filter((item) => item.authorization === "authorized").map((item) => item.studentId);
    const items = event.items.map((item, index) => {
      const claimer = authorizedIds[index];
      return claimer ? { ...item, claims: [{ studentId: claimer, quantity: Math.max(1, Math.floor(item.quantity / 4)) }] } : item;
    });
    return { ...event, participants, items };
  });
}
