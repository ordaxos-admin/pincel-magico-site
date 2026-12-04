/**
 * Captação de alunos (demonstração).
 * Acompanha famílias interessadas desde o primeiro contato até a pré-matrícula.
 * A matrícula em si continua no fluxo oficial da Secretaria (`enrollments`).
 */

export const ADMISSION_STAGES = Object.freeze([
  { id: "contact", label: "Primeiro contato" },
  { id: "visit_scheduled", label: "Visita agendada" },
  { id: "visit_done", label: "Visita realizada" },
  { id: "preenrollment", label: "Pré-matrícula" },
  { id: "enrolled", label: "Matriculado" },
]);
export const ADMISSION_LOST_STAGE = "lost";
export const ADMISSION_SOURCES = Object.freeze(["Instagram", "Indicação de família", "Passou em frente à escola", "Telefone", "Site", "Evento da escola"]);
export const ADMISSION_LOST_REASONS = Object.freeze(["Preço", "Distância", "Escolheu outra escola", "Sem retorno", "Outro motivo"]);
export const ADMISSION_SEGMENTS = Object.freeze(["Educação Infantil", "Ensino Fundamental · Anos iniciais", "Ensino Fundamental · Anos finais"]);

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const stageIndex = (id) => ADMISSION_STAGES.findIndex((stage) => stage.id === id);
const isPositiveInt = (value) => Number.isSafeInteger(value) && value > 0;

export function getAdmissionStageLabel(id) {
  if (id === ADMISSION_LOST_STAGE) return "Perdido";
  return ADMISSION_STAGES.find((stage) => stage.id === id)?.label ?? id;
}

export function createAdmissionLead(leads, input, todayIso) {
  if (!Array.isArray(leads)) throw new TypeError("Leads must be an array.");
  if (!isPositiveInt(input?.id)) throw new TypeError("A valid lead identifier is required.");
  if (leads.some((item) => item?.id === input.id)) throw new Error("Lead identifier already exists.");
  const familyName = typeof input.familyName === "string" ? input.familyName.trim() : "";
  const childLabel = typeof input.childLabel === "string" ? input.childLabel.trim() : "";
  if (!familyName) throw new TypeError("The family name is required.");
  if (!ADMISSION_SEGMENTS.includes(input.segment)) throw new TypeError("A valid segment is required.");
  if (!ADMISSION_SOURCES.includes(input.source)) throw new TypeError("A valid source is required.");
  if (!ISO_DATE.test(todayIso ?? "")) throw new TypeError("A valid current date is required.");
  return [...leads, {
    id: input.id,
    familyName: familyName.slice(0, 120),
    childLabel: childLabel.slice(0, 120),
    segment: input.segment,
    source: input.source,
    stage: "contact",
    createdAt: todayIso,
    updatedAt: todayIso,
    visitDate: null,
    nextActionDate: typeof input.nextActionDate === "string" && ISO_DATE.test(input.nextActionDate) ? input.nextActionDate : todayIso,
    lostReason: null,
    notes: typeof input.notes === "string" ? input.notes.trim().slice(0, 500) : "",
  }];
}

/**
 * Avança, volta ou marca como perdido. Só aceita passos coerentes:
 * - avançar para a etapa seguinte (ou pular visita agendada → pré-matrícula);
 * - marcar como perdido exige motivo;
 * - reabrir um perdido volta ao primeiro contato.
 */
export function moveAdmissionLead(leads, leadId, toStage, todayIso, extra = {}) {
  if (!Array.isArray(leads)) throw new TypeError("Leads must be an array.");
  if (!ISO_DATE.test(todayIso ?? "")) throw new TypeError("A valid current date is required.");
  const index = leads.findIndex((item) => item?.id === leadId);
  if (index < 0) throw new Error("Lead not found.");
  const lead = leads[index];
  const isLost = lead.stage === ADMISSION_LOST_STAGE;
  let next;
  if (toStage === ADMISSION_LOST_STAGE) {
    if (isLost || lead.stage === "enrolled") throw new Error("This lead cannot be marked as lost.");
    if (!ADMISSION_LOST_REASONS.includes(extra.lostReason)) throw new TypeError("A valid lost reason is required.");
    next = { ...lead, stage: ADMISSION_LOST_STAGE, lostReason: extra.lostReason, nextActionDate: null };
  } else if (isLost) {
    if (toStage !== "contact") throw new Error("A lost lead can only be reopened as first contact.");
    next = { ...lead, stage: "contact", lostReason: null, nextActionDate: todayIso };
  } else {
    const from = stageIndex(lead.stage);
    const to = stageIndex(toStage);
    if (to < 0 || from < 0) throw new TypeError("Unknown admission stage.");
    if (to <= from) throw new Error("The lead can only move forward.");
    if (to - from > 1 && !(lead.stage === "contact" && toStage === "preenrollment")) {
      throw new Error("The lead cannot skip stages.");
    }
    if (toStage === "visit_scheduled") {
      if (!ISO_DATE.test(extra.visitDate ?? "") || extra.visitDate < todayIso) {
        throw new RangeError("A visit needs today's date or a future date.");
      }
    }
    next = {
      ...lead,
      stage: toStage,
      visitDate: toStage === "visit_scheduled" ? extra.visitDate : lead.visitDate,
      nextActionDate: toStage === "enrolled" ? null
        : toStage === "visit_scheduled" ? extra.visitDate
        : ISO_DATE.test(extra.nextActionDate ?? "") ? extra.nextActionDate : todayIso,
    };
  }
  next.updatedAt = todayIso;
  if (typeof extra.notes === "string" && extra.notes.trim()) next.notes = extra.notes.trim().slice(0, 500);
  return leads.map((item, i) => i === index ? next : item);
}

/** Famílias que precisam de um retorno hoje ou que ficaram sem retorno. */
export function getFollowUpQueue(leads, todayIso) {
  if (!Array.isArray(leads) || !ISO_DATE.test(todayIso ?? "")) return [];
  return leads
    .filter((lead) => lead && lead.stage !== ADMISSION_LOST_STAGE && lead.stage !== "enrolled" && ISO_DATE.test(lead.nextActionDate ?? "") && lead.nextActionDate <= todayIso)
    .sort((a, b) => a.nextActionDate.localeCompare(b.nextActionDate));
}

const percent = (part, whole) => whole > 0 ? Math.round((part / whole) * 1000) / 10 : 0;

/**
 * Funil acumulado: cada etapa conta quem chegou até ela ou além. Perdidos são contados à parte.
 */
export function summarizeAdmissions(leads) {
  const list = Array.isArray(leads) ? leads.filter(Boolean) : [];
  const total = list.length;
  const lost = list.filter((lead) => lead.stage === ADMISSION_LOST_STAGE);
  const open = list.filter((lead) => lead.stage !== ADMISSION_LOST_STAGE && lead.stage !== "enrolled");
  const enrolled = list.filter((lead) => lead.stage === "enrolled");
  // Toda família registrada fez o primeiro contato (inclusive as perdidas); nas demais etapas,
  // perdidas não entram porque não sabemos até onde chegaram.
  const reached = (stageId) => stageId === "contact"
    ? total
    : list.filter((lead) => lead.stage !== ADMISSION_LOST_STAGE && stageIndex(lead.stage) >= stageIndex(stageId)).length;
  const funnel = ADMISSION_STAGES.map((stage) => ({
    ...stage,
    current: list.filter((lead) => lead.stage === stage.id).length,
    reached: reached(stage.id),
  }));
  const bySource = ADMISSION_SOURCES.map((source) => {
    const items = list.filter((lead) => lead.source === source);
    const won = items.filter((lead) => lead.stage === "enrolled").length;
    return { source, total: items.length, enrolled: won, conversion: percent(won, items.length) };
  }).filter((item) => item.total > 0).sort((a, b) => b.total - a.total);
  const lostByReason = ADMISSION_LOST_REASONS.map((reason) => ({
    reason, total: lost.filter((lead) => lead.lostReason === reason).length,
  })).filter((item) => item.total > 0).sort((a, b) => b.total - a.total);
  return {
    total, open: open.length, enrolled: enrolled.length, lost: lost.length,
    conversion: percent(enrolled.length, total),
    visitRate: percent(reached("visit_done"), total),
    funnel, bySource, lostByReason,
  };
}

/** Vagas por turma ativa: capacidade menos estudantes vinculados. */
export function summarizeVacancies(classes, students) {
  if (!Array.isArray(classes)) return { classes: [], totalCapacity: 0, totalOccupied: 0, totalVacancies: 0, occupancyRate: 0, withoutCapacity: 0 };
  const active = classes.filter((item) => item?.status === "Ativa");
  const rows = active.map((item) => {
    const occupied = (Array.isArray(students) ? students : []).filter((student) =>
      student && student.status !== "Inativo" && student.status !== "Inativa" &&
      (student.classId === item.id || (!Number.isSafeInteger(student.classId) && student.className === item.name))).length;
    const hasCapacity = Number.isSafeInteger(item.capacity) && item.capacity > 0;
    return {
      id: item.id, name: item.name, stage: item.stage, occupied,
      capacity: hasCapacity ? item.capacity : null,
      vacancies: hasCapacity ? Math.max(0, item.capacity - occupied) : null,
      occupancyRate: hasCapacity ? percent(occupied, item.capacity) : null,
    };
  });
  const withCapacity = rows.filter((row) => row.capacity !== null);
  const totalCapacity = withCapacity.reduce((sum, row) => sum + row.capacity, 0);
  const totalOccupied = withCapacity.reduce((sum, row) => sum + row.occupied, 0);
  return {
    classes: rows, totalCapacity, totalOccupied,
    totalVacancies: Math.max(0, totalCapacity - totalOccupied),
    occupancyRate: percent(totalOccupied, totalCapacity),
    withoutCapacity: rows.length - withCapacity.length,
  };
}

function offsetDate(todayIso, days) {
  const [year, month, day] = todayIso.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day + days)).toISOString().slice(0, 10);
}

/** Famílias fictícias para a demonstração; datas relativas a hoje. */
export function buildDemoAdmissionLeads(todayIso) {
  const lead = (id, familyName, childLabel, segment, source, stage, createdOffset, extra = {}) => ({
    id, familyName, childLabel, segment, source, stage,
    createdAt: offsetDate(todayIso, createdOffset), updatedAt: offsetDate(todayIso, extra.updatedOffset ?? createdOffset),
    visitDate: extra.visitOffset === undefined ? null : offsetDate(todayIso, extra.visitOffset),
    nextActionDate: extra.nextOffset === undefined ? null : offsetDate(todayIso, extra.nextOffset),
    lostReason: extra.lostReason ?? null, notes: extra.notes ?? "",
  });
  return [
    lead(1, "Família demonstração A", "Criança · 4 anos", "Educação Infantil", "Instagram", "contact", -2, { nextOffset: 0, notes: "Perguntou sobre horário integral." }),
    lead(2, "Família demonstração B", "Criança · 6 anos", "Ensino Fundamental · Anos iniciais", "Indicação de família", "visit_scheduled", -6, { visitOffset: 2, nextOffset: 2 }),
    lead(3, "Família demonstração C", "Criança · 3 anos", "Educação Infantil", "Passou em frente à escola", "contact", -9, { nextOffset: -3, notes: "Sem retorno há 3 dias." }),
    lead(4, "Família demonstração D", "Criança · 8 anos", "Ensino Fundamental · Anos iniciais", "Instagram", "visit_done", -12, { updatedOffset: -4, visitOffset: -4, nextOffset: 0, notes: "Gostou da proposta; aguarda resposta do cônjuge." }),
    lead(5, "Família demonstração E", "Criança · 5 anos", "Educação Infantil", "Indicação de família", "preenrollment", -20, { updatedOffset: -2, nextOffset: 3 }),
    lead(6, "Família demonstração F", "Criança · 7 anos", "Ensino Fundamental · Anos iniciais", "Indicação de família", "enrolled", -30, { updatedOffset: -10 }),
    lead(7, "Família demonstração G", "Criança · 4 anos", "Educação Infantil", "Telefone", "lost", -25, { updatedOffset: -14, lostReason: "Preço" }),
    lead(8, "Família demonstração H", "Criança · 9 anos", "Ensino Fundamental · Anos finais", "Site", "lost", -18, { updatedOffset: -8, lostReason: "Distância" }),
    lead(9, "Família demonstração I", "Criança · 6 anos", "Ensino Fundamental · Anos iniciais", "Evento da escola", "visit_done", -15, { updatedOffset: -6, visitOffset: -6, nextOffset: -1, notes: "Pediu simulação de mensalidade." }),
  ];
}

export function mergeDemoAdmissionLeads(current, todayIso) {
  const result = Array.isArray(current) ? [...current] : [];
  const seen = new Set(result.filter(Boolean).map((item) => item.id));
  for (const item of buildDemoAdmissionLeads(todayIso)) {
    if (!seen.has(item.id)) { result.push(item); seen.add(item.id); }
  }
  return result;
}
