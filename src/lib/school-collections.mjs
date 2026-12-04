import { calculateChargeBalance } from "./school-academic-finance.mjs";

/**
 * Cobrança e inadimplência (demonstração).
 * Funções puras sobre as coleções canônicas `bills`, `payments` e `collectionActions`.
 * Nenhuma mensagem é enviada: as ações apenas registram o que a escola faria.
 */

export const AGING_BUCKETS = Object.freeze([
  { id: "1-15", label: "1 a 15 dias", min: 1, max: 15 },
  { id: "16-30", label: "16 a 30 dias", min: 16, max: 30 },
  { id: "31-60", label: "31 a 60 dias", min: 31, max: 60 },
  { id: "60+", label: "Mais de 60 dias", min: 61, max: Number.POSITIVE_INFINITY },
]);

export const COLLECTION_ACTION_TYPES = Object.freeze(["reminder", "promise", "negotiation", "note"]);
export const COLLECTION_ACTION_LABELS = Object.freeze({
  reminder: "Lembrete registrado",
  promise: "Promessa de pagamento",
  negotiation: "Negociação com a Direção",
  note: "Observação",
});

const roundMoney = (value) => Math.round((value + Number.EPSILON) * 100) / 100;
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

export function isIsoDate(value) {
  if (typeof value !== "string" || !ISO_DATE.test(value)) return false;
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

export function daysBetween(fromIso, toIso) {
  if (!isIsoDate(fromIso) || !isIsoDate(toIso)) return 0;
  const [fy, fm, fd] = fromIso.split("-").map(Number);
  const [ty, tm, td] = toIso.split("-").map(Number);
  return Math.round((Date.UTC(ty, tm - 1, td) - Date.UTC(fy, fm - 1, fd)) / 86400000);
}

export function shiftIsoDate(iso, days) {
  if (!isIsoDate(iso)) throw new TypeError("A valid ISO date is required.");
  const [year, month, day] = iso.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day + days));
  return date.toISOString().slice(0, 10);
}

export function getAgingBucket(daysOverdue) {
  if (!Number.isFinite(daysOverdue) || daysOverdue < 1) return null;
  return AGING_BUCKETS.find((bucket) => daysOverdue >= bucket.min && daysOverdue <= bucket.max) ?? null;
}

/** Régua de cobrança: o tom sobe conforme o atraso, sempre respeitoso. */
export function getCollectionStage(daysOverdue) {
  if (!Number.isFinite(daysOverdue) || daysOverdue < 1) {
    return { id: "none", label: "Em dia", owner: "—", tone: "success", guidance: "Nenhuma ação necessária." };
  }
  if (daysOverdue <= 4) {
    return { id: "reminder", label: "Lembrete amigável", owner: "Financeiro", tone: "info", guidance: "Aviso curto pelo portal; muitos atrasos são esquecimento." };
  }
  if (daysOverdue <= 14) {
    return { id: "notice", label: "Aviso de atraso", owner: "Financeiro", tone: "warning", guidance: "Reforçar o vencimento e oferecer a 2ª via." };
  }
  if (daysOverdue <= 29) {
    return { id: "contact", label: "Contato direto", owner: "Financeiro", tone: "warning", guidance: "Ligação ou conversa para entender o motivo e combinar uma data." };
  }
  return { id: "negotiation", label: "Negociação com a Direção", owner: "Direção", tone: "danger", guidance: "Proposta de acordo e acompanhamento próximo da família." };
}

/** Lista as cobranças vencidas com saldo, da mais antiga para a mais recente. */
export function getOverdueBills(bills, todayIso) {
  if (!Array.isArray(bills) || !isIsoDate(todayIso)) return [];
  return bills
    .filter((bill) => bill && isIsoDate(bill.due) && bill.status !== "Cancelada" && bill.status !== "Anulada")
    .map((bill) => {
      const balance = calculateChargeBalance(bill);
      const daysOverdue = daysBetween(bill.due, todayIso);
      return { ...bill, balance, daysOverdue, bucket: getAgingBucket(daysOverdue), stage: getCollectionStage(daysOverdue) };
    })
    .filter((bill) => bill.balance > 0 && bill.daysOverdue >= 1)
    .sort((a, b) => b.daysOverdue - a.daysOverdue || b.balance - a.balance);
}

/**
 * Indicadores para a Direção.
 * Taxa de inadimplência = saldo vencido ÷ valor cobrado com vencimento até hoje.
 */
export function summarizeDelinquency(bills, todayIso) {
  const empty = {
    totalOverdue: 0, overdueCount: 0, studentsInArrears: 0, delinquencyRate: 0,
    billedToDate: 0, upcoming: 0, buckets: AGING_BUCKETS.map((bucket) => ({ ...bucket, count: 0, amount: 0 })),
  };
  if (!Array.isArray(bills) || !isIsoDate(todayIso)) return empty;
  const overdue = getOverdueBills(bills, todayIso);
  const totalOverdue = roundMoney(overdue.reduce((sum, item) => sum + item.balance, 0));
  const students = new Set(overdue.map((item) => item.studentId ?? item.student));
  const dueToDate = bills.filter((bill) => bill && isIsoDate(bill.due) && bill.due <= todayIso && bill.status !== "Cancelada" && bill.status !== "Anulada");
  const billedToDate = roundMoney(dueToDate.reduce((sum, bill) => sum + (Number.isFinite(bill.amount) ? bill.amount : 0), 0));
  const upcoming = roundMoney(bills
    .filter((bill) => bill && isIsoDate(bill.due) && bill.due > todayIso && bill.status !== "Cancelada" && bill.status !== "Anulada")
    .reduce((sum, bill) => sum + calculateChargeBalance(bill), 0));
  return {
    totalOverdue,
    overdueCount: overdue.length,
    studentsInArrears: students.size,
    billedToDate,
    upcoming,
    delinquencyRate: billedToDate > 0 ? Math.round((totalOverdue / billedToDate) * 1000) / 10 : 0,
    buckets: AGING_BUCKETS.map((bucket) => {
      const items = overdue.filter((item) => item.bucket?.id === bucket.id);
      return { ...bucket, count: items.length, amount: roundMoney(items.reduce((sum, item) => sum + item.balance, 0)) };
    }),
  };
}

/** Texto sugerido para a família; a escola revisa antes de qualquer envio real. */
export function buildCollectionMessage(bill, schoolName) {
  const stage = bill?.stage ?? getCollectionStage(bill?.daysOverdue ?? 0);
  const student = bill?.student ?? "o estudante";
  const reference = bill?.reference ?? "mensalidade";
  const amount = Number.isFinite(bill?.balance) ? bill.balance.toLocaleString("pt-BR", { style: "currency", currency: "BRL" }) : "";
  const school = schoolName || "a escola";
  switch (stage.id) {
    case "reminder":
      return `Olá! Passando para lembrar que a ${reference} de ${student} (${amount}) venceu há poucos dias. Se já pagou, desconsidere. Qualquer dúvida, ${school} está à disposição.`;
    case "notice":
      return `Olá! Identificamos que a ${reference} de ${student} (${amount}) segue em aberto. Você pode regularizar pelo portal ou falar com o financeiro de ${school} para a 2ª via.`;
    case "contact":
      return `Olá! Gostaríamos de conversar sobre a ${reference} de ${student} (${amount}). Podemos combinar uma data que caiba para a sua família? ${school} quer ajudar a encontrar a melhor solução.`;
    case "negotiation":
      return `Olá! Valorizamos muito a presença de ${student} em ${school}. Há valores em aberto (${amount}) e gostaríamos de propor um acordo com a Direção, com condições que caibam no seu orçamento.`;
    default:
      return "";
  }
}

function isPositiveInt(value) {
  return Number.isSafeInteger(value) && value > 0;
}

/**
 * Registra uma ação de cobrança sem alterar a cobrança original (coleção só de acréscimos).
 * Promessa exige data de hoje ou futura e no máximo 90 dias à frente.
 */
export function registerCollectionAction(actions, bills, input, todayIso) {
  if (!Array.isArray(actions) || !Array.isArray(bills)) throw new TypeError("Actions and charges must be arrays.");
  if (!isPositiveInt(input?.id)) throw new TypeError("A valid action identifier is required.");
  if (actions.some((item) => item?.id === input.id)) throw new Error("Action identifier already exists.");
  if (!COLLECTION_ACTION_TYPES.includes(input?.type)) throw new TypeError("Unknown collection action type.");
  if (!isPositiveInt(input?.chargeId)) throw new TypeError("A valid charge is required.");
  const charge = bills.find((bill) => bill?.id === input.chargeId);
  if (!charge) throw new Error("Charge not found.");
  if (calculateChargeBalance(charge) <= 0) throw new Error("Charge has no outstanding balance.");
  if (!isIsoDate(todayIso)) throw new TypeError("A valid current date is required.");
  const note = typeof input.note === "string" ? input.note.trim().slice(0, 500) : "";
  let promisedDate = null;
  if (input.type === "promise") {
    if (!isIsoDate(input.promisedDate)) throw new TypeError("A promise requires a valid date.");
    if (input.promisedDate < todayIso) throw new RangeError("The promised date cannot be in the past.");
    if (daysBetween(todayIso, input.promisedDate) > 90) throw new RangeError("The promised date is too far ahead.");
    promisedDate = input.promisedDate;
  }
  if ((input.type === "note" || input.type === "negotiation") && !note) throw new TypeError("A note is required for this action.");
  return [...actions, {
    id: input.id,
    chargeId: charge.id,
    studentId: charge.studentId ?? null,
    student: charge.student,
    type: input.type,
    channel: "portal",
    promisedDate,
    note,
    message: typeof input.message === "string" ? input.message.trim().slice(0, 1000) : "",
    actorRole: typeof input.actorRole === "string" ? input.actorRole : "finance",
    createdAt: typeof input.createdAt === "string" && input.createdAt ? input.createdAt : todayIso,
  }];
}

export function getLatestActionByCharge(actions) {
  const map = new Map();
  if (!Array.isArray(actions)) return map;
  for (const action of actions) {
    if (!action || !isPositiveInt(action.chargeId)) continue;
    const current = map.get(action.chargeId);
    if (!current || String(action.createdAt) >= String(current.createdAt)) map.set(action.chargeId, action);
  }
  return map;
}

/** Promessa vencida e ainda sem pagamento = quebrada; precisa de novo contato. */
export function isPromiseBroken(action, bill, todayIso) {
  if (action?.type !== "promise" || !isIsoDate(action.promisedDate) || !bill) return false;
  return action.promisedDate < todayIso && calculateChargeBalance(bill) > 0;
}

function offsetDate(todayIso, days) {
  return shiftIsoDate(todayIso, days);
}

/**
 * Cenário fictício de recebíveis para a demonstração (datas relativas a hoje).
 * Os mesmos registros alimentam o seed padrão e o botão de carga para navegadores antigos.
 */
export function buildDemoReceivablesSeed(todayIso) {
  const billingPlans = [
    { id: 3, studentId: 2, student: "Lucas Nogueira", monthlyAmount: 480, dueDay: 10, discountAmount: 0, startCompetence: "2026-01", status: "Ativo" },
    { id: 4, studentId: 4, student: "Pedro Lima", monthlyAmount: 480, dueDay: 10, discountAmount: 0, startCompetence: "2026-01", status: "Ativo" },
  ];
  const bills = [
    { id: 4, studentId: 2, student: "Lucas Nogueira", planId: 3, competence: "previous", category: "Mensalidade", reference: "Mensalidade · atrasada (demonstração)", due: offsetDate(todayIso, -3), amount: 480, paidAmount: 0, status: "Em aberto" },
    { id: 5, studentId: 4, student: "Pedro Lima", planId: 4, competence: "previous-2", category: "Mensalidade", reference: "Mensalidade · atrasada (demonstração)", due: offsetDate(todayIso, -48), amount: 480, paidAmount: 0, status: "Em aberto" },
    { id: 6, studentId: 4, student: "Pedro Lima", planId: 4, competence: "previous", category: "Mensalidade", reference: "Mensalidade · atrasada (demonstração)", due: offsetDate(todayIso, -18), amount: 480, paidAmount: 0, status: "Em aberto" },
    { id: 7, studentId: 3, student: "Sofia Ribeiro", planId: 2, competence: "previous", category: "Mensalidade", reference: "Mensalidade · pagamento parcial (demonstração)", due: offsetDate(todayIso, -9), amount: 480, paidAmount: 240, status: "Parcial" },
    { id: 8, studentId: 1, student: "Clara Matos", planId: 1, competence: "previous", category: "Mensalidade", reference: "Mensalidade · paga em dia (demonstração)", due: offsetDate(todayIso, -24), amount: 480, paidAmount: 480, status: "Recebido" },
  ].map((bill) => ({ ...bill, competence: bill.due.slice(0, 7) }));
  // Histórico de meses anteriores pagos em dia: dá uma base realista para a taxa de inadimplência.
  const history = [];
  const historyPayments = [];
  const historyStudents = [
    { studentId: 1, student: "Clara Matos", planId: 1 },
    { studentId: 2, student: "Lucas Nogueira", planId: 3 },
    { studentId: 3, student: "Sofia Ribeiro", planId: 2 },
    { studentId: 4, student: "Pedro Lima", planId: 4 },
  ];
  let sequence = 0;
  for (let month = 1; month <= 6; month += 1) {
    for (const item of historyStudents) {
      const id = 100 + sequence;
      const due = offsetDate(todayIso, -(30 * month + 30));
      history.push({ id, studentId: item.studentId, student: item.student, planId: item.planId, competence: due.slice(0, 7), category: "Mensalidade", reference: "Mensalidade · paga em dia (demonstração)", due, amount: 480, paidAmount: 480, status: "Recebido" });
      historyPayments.push({ id, chargeId: id, studentId: item.studentId, student: item.student, amount: 480, paidAt: due, method: "PIX", note: "Pagamento de demonstração" });
      sequence += 1;
    }
  }
  bills.push(...history);
  const payments = [
    { id: 1, chargeId: 7, studentId: 3, student: "Sofia Ribeiro", amount: 240, paidAt: offsetDate(todayIso, -6), method: "PIX", note: "Pagamento parcial de demonstração" },
    { id: 2, chargeId: 8, studentId: 1, student: "Clara Matos", amount: 480, paidAt: offsetDate(todayIso, -25), method: "PIX", note: "Pagamento de demonstração" },
    ...historyPayments,
  ];
  return { billingPlans, bills, payments };
}

/** Histórico fictício da régua de cobrança, ligado às cobranças do cenário de recebíveis (ids 4 a 7). */
export function buildDemoCollectionActions(todayIso) {
  const action = (id, chargeId, studentId, student, type, offset, extra = {}) => ({
    id, chargeId, studentId, student, type, channel: "portal", promisedDate: null, note: "", message: "",
    actorRole: "finance", createdAt: offsetDate(todayIso, offset), ...extra,
  });
  return [
    action(1, 5, 4, "Pedro Lima", "reminder", -30, { message: "Lembrete enviado pelo portal (demonstração)." }),
    action(2, 5, 4, "Pedro Lima", "negotiation", -10, { actorRole: "direction", note: "Família pediu parcelamento; Direção ofereceu duas parcelas (demonstração)." }),
    action(3, 6, 4, "Pedro Lima", "promise", -8, { promisedDate: offsetDate(todayIso, 5), note: "Promete pagar no próximo recebimento (demonstração)." }),
    action(4, 7, 3, "Sofia Ribeiro", "promise", -6, { promisedDate: offsetDate(todayIso, -2), note: "Prometeu quitar o restante; prazo passou (demonstração)." }),
    action(5, 4, 2, "Lucas Nogueira", "reminder", -1, { message: "Lembrete amigável enviado (demonstração)." }),
  ];
}

function mergeById(current, seeds) {
  const result = Array.isArray(current) ? [...current] : [];
  const seen = new Set(result.filter((item) => item && typeof item === "object").map((item) => item.id));
  for (const item of seeds) {
    if (!seen.has(item.id)) { result.push(item); seen.add(item.id); }
  }
  return result;
}

/** Acrescenta o cenário de demonstração sem apagar nada do que já existe. */
export function mergeDemoReceivablesSeed(data, todayIso) {
  const seed = buildDemoReceivablesSeed(todayIso);
  return {
    billingPlans: mergeById(data?.billingPlans, seed.billingPlans),
    bills: mergeById(data?.bills, seed.bills),
    payments: mergeById(data?.payments, seed.payments),
  };
}
