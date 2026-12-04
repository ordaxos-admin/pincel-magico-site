import { buildDemoReceivablesSeed, buildDemoCollectionActions, shiftIsoDate } from "./school-collections.mjs";
import { buildDemoAdmissionLeads } from "./school-admissions.mjs";

/**
 * Fonte única (SSOT) dos dados FICTÍCIOS da demonstração.
 * Nomes, famílias, telefones e valores são inventados; nada aqui vem de pessoas reais.
 * Tudo que é relativo a datas recebe o "hoje" por parâmetro, para a demonstração nunca ficar velha.
 */

const EF = "Ensino Fundamental · Anos iniciais";
const EI4 = "Educação Infantil · G4";
const EI5 = "Educação Infantil · G5";

/** Turmas: os ids 1 a 4 são os da demonstração original; o portal do aluno/docente usa estes nomes. */
export const DEMO_CLASSES = Object.freeze([
  { id: 1, name: "2º ano · Turma B", stage: EF, year: 2026, shift: "Vespertino", room: "Sala 4", capacity: 20, status: "Ativa" },
  { id: 2, name: "3º ano · Turma A", stage: EF, year: 2026, shift: "Matutino", room: "Sala 5", capacity: 20, status: "Ativa" },
  { id: 3, name: "4º ano · Turma A", stage: EF, year: 2026, shift: "Matutino", room: "Sala 6", capacity: 20, status: "Ativa" },
  { id: 4, name: "5º ano · Turma B", stage: EF, year: 2026, shift: "Vespertino", room: "Sala 7", capacity: 20, status: "Ativa" },
  { id: 5, name: "1º ano · Turma A", stage: EF, year: 2026, shift: "Matutino", room: "Sala 3", capacity: 20, status: "Ativa" },
  { id: 6, name: "G4 · Turma A", stage: EI4, year: 2026, shift: "Matutino", room: "Sala 1", capacity: 16, status: "Ativa" },
  { id: 7, name: "G5 · Turma A", stage: EI5, year: 2026, shift: "Matutino", room: "Sala 2", capacity: 16, status: "Ativa" },
]);
export const DEMO_CLASS_NAMES = Object.freeze(DEMO_CLASSES.map((item) => item.name));
const classById = new Map(DEMO_CLASSES.map((item) => [item.id, item]));

/** Estudantes além dos quatro originais (ids 1 a 4). [id, nome, turma] */
const EXTRA_STUDENTS = [
  [5, "Helena Prado", 2], [6, "Davi Albuquerque", 2], [7, "Isabela Fonseca", 2], [8, "Miguel Teixeira", 2], [9, "Laura Cardoso", 2],
  [10, "Gael Barbosa", 3], [11, "Alice Monteiro", 3], [12, "Théo Carvalho", 3], [13, "Manuela Freitas", 3],
  [14, "Arthur Mendes", 4], [15, "Cecília Rocha", 4], [16, "Heitor Azevedo", 4], [17, "Valentina Castro", 4],
  [18, "Bernardo Pinto", 1], [19, "Luiza Correia", 1], [20, "Samuel Araújo", 1], [21, "Lorena Batista", 1],
  [22, "Enzo Cavalcanti", 5], [23, "Maria Eduarda Sales", 5], [24, "Lucca Ferraz", 5], [25, "Pietra Nascimento", 5],
  [26, "Ravi Macedo", 6], [27, "Aurora Lacerda", 6], [28, "Benício Torres", 6],
  [29, "Antônia Vidal", 7], [30, "Nicolas Borges", 7], [31, "Yasmin Coelho", 7],
];

/** Os quatro estudantes originais, usados em cálculos que dependem de nome/turma. */
const BASE_STUDENTS = [
  { id: 1, name: "Clara Matos", classId: 2 },
  { id: 2, name: "Lucas Nogueira", classId: 3 },
  { id: 3, name: "Sofia Ribeiro", classId: 4 },
  { id: 4, name: "Pedro Lima", classId: 1 },
];
const HEALTH_NOTES = {
  5: { allergies: "Alergia a amendoim (exemplo fictício)", medications: "Nenhum", healthPlan: "Plano de exemplo", bloodType: "O+", specialNeeds: "", notes: "Cardápio sem amendoim." },
  10: { allergies: "Nenhuma informada", medications: "Bombinha para asma, se necessário (exemplo)", healthPlan: "", bloodType: "A+", specialNeeds: "", notes: "Avisar a família em caso de crise." },
  26: { allergies: "Intolerância à lactose (exemplo fictício)", medications: "Nenhum", healthPlan: "Plano de exemplo", bloodType: "", specialNeeds: "", notes: "Oferecer alternativa sem leite no lanche." },
};
function buildProfile(id, name) {
  const health = HEALTH_NOTES[id] ?? { allergies: "Não informado no cadastro de demonstração", medications: "Não informado no cadastro de demonstração", healthPlan: "", bloodType: "", specialNeeds: "", notes: "" };
  const first = name.split(" ")[0];
  return {
    cpf: "", identityDocument: "", birthDate: "2018-06-15",
    address: "Endereço fictício de demonstração · Salvador/BA",
    health,
    emergencyContacts: [{ id: 1, name: "Responsável de " + first + " (fictício)", relationship: "Responsável", phone: "(71) 0000-" + String(1000 + id) }],
    authorizedPickup: ["Responsável de " + first + " (fictício)"],
    imageConsentStatus: id % 5 === 0 ? "denied" : id % 3 === 0 ? "not_requested" : "granted",
    imageConsentUpdatedAt: null,
  };
}
const students = EXTRA_STUDENTS.map(([id, name, classId]) => ({
  id, name, classId, className: classById.get(classId).name, status: "Ativo",
  ...(HEALTH_NOTES[id] || id % 4 === 0 ? { profile: buildProfile(id, name) } : {}),
}));
export const DEMO_STUDENT_IDS = Object.freeze([...BASE_STUDENTS.map((s) => s.id), ...students.map((s) => s.id)]);

const staff = [
  { id: 4, name: "Diego Moreira", role: "Docente · 1º e 2º ano", status: "Ativo", assignedClassIds: [1, 5] },
  { id: 5, name: "Patrícia Lemos", role: "Docente · Educação Infantil", status: "Ativa", assignedClassIds: [6, 7] },
  { id: 6, name: "Carla Mendonça", role: "Direção", status: "Ativa" },
  { id: 7, name: "Joana Pires", role: "Financeiro", status: "Ativa" },
  { id: 8, name: "Rita Gomes", role: "Biblioteca", status: "Ativa" },
  { id: 9, name: "Sérgio Lopes", role: "Operações e infraestrutura", status: "Ativo" },
];

const enrollments = [
  { id: 4, name: "Estudante demonstração 08", stage: "Educação Infantil", classId: 6, className: "G4 · Turma A", status: "Aguardando conferência", documents: "4 de 4", documentsRequired: 4, documentsReceived: 4 },
  { id: 5, name: "Ravi Macedo", stage: "Educação Infantil", classId: 6, className: "G4 · Turma A", status: "Matrícula confirmada", documents: "4 de 4", documentsRequired: 4, documentsReceived: 4, studentId: 26, confirmedAt: "2026-01-20" },
  { id: 6, name: "Yasmin Coelho", stage: "Educação Infantil", classId: 7, className: "G5 · Turma A", status: "Matrícula confirmada", documents: "4 de 4", documentsRequired: 4, documentsReceived: 4, studentId: 31, confirmedAt: "2026-01-22" },
];

const subjects = { 1: "Língua Portuguesa", 2: "Matemática", 3: "Ciências" };
function assessmentsFor(todayIso) {
  const row = (id, classId, subjectId, title, offset, weight) => ({
    id, title, subjectId, className: classById.get(classId).name, classId, termId: 1,
    date: shiftIsoDate(todayIso, offset), weight, status: "Aplicada",
  });
  return [
    row(5, 3, 1, "Avaliação de leitura", -30, 1), row(6, 3, 2, "Resolução de problemas", -18, 2),
    row(7, 4, 1, "Produção textual", -28, 1.5), row(8, 4, 3, "Experiências com plantas", -14, 1),
    row(9, 1, 1, "Leitura e escrita", -26, 1), row(10, 1, 2, "Operações do dia a dia", -12, 2),
    row(11, 5, 1, "Leitura e escrita", -24, 1), row(12, 5, 2, "Números e formas", -10, 2),
  ];
}

/** Gerador pseudoaleatório determinístico: a demonstração é sempre a mesma. */
function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const FEEDBACKS = ["Boa participação.", "Pode se organizar melhor.", "Evolução visível.", "Ótima dedicação.", "Revisar os conceitos em casa."];
function gradesFor(assessments, everyone) {
  const grades = [];
  let id = 100;
  for (const assessment of assessments) {
    for (const student of everyone.filter((item) => item.classId === assessment.classId)) {
      // Os três lançamentos de Clara já existem na demonstração original.
      if (student.id === 1 && assessment.id <= 3) continue;
      const rand = mulberry32(student.id * 100 + assessment.id);
      const score = Math.min(10, Math.round((5.5 + rand() * 4.5) * 2) / 2);
      grades.push({ id, assessmentId: assessment.id, studentId: student.id, score, feedback: FEEDBACKS[Math.floor(rand() * FEEDBACKS.length)], updatedAt: assessment.date });
      id += 1;
    }
  }
  return grades;
}

function schoolDays(todayIso, count) {
  const days = [todayIso];
  let offset = 0;
  while (days.length < count) {
    offset -= 1;
    const date = shiftIsoDate(todayIso, offset);
    const weekday = new Date(date + "T12:00:00Z").getUTCDay();
    if (weekday !== 0 && weekday !== 6) days.push(date);
  }
  return days;
}
function attendanceFor(todayIso, everyone) {
  const records = [];
  let id = 1000;
  for (const student of everyone) {
    schoolDays(todayIso, 10).forEach((date, index) => {
      // Os registros de hoje de Clara, Lucas e Sofia já existem na demonstração original.
      if (index === 0 && student.id <= 3) return;
      const rand = mulberry32(student.id * 31 + index * 7)();
      const status = rand < 0.9 ? "Presente" : rand < 0.94 ? "Atrasado" : rand < 0.97 ? "Falta justificada" : "Falta";
      records.push({ id, studentId: student.id, student: student.name, classId: student.classId, className: classById.get(student.classId).name, date, status });
      id += 1;
    });
  }
  return records;
}

function billingFor(todayIso, everyone) {
  const plans = [];
  const bills = [];
  const payments = [];
  let planId = 100;
  let billId = 1000;
  let paymentId = 1000;
  const overdueOffsets = { 9: -5, 13: -12, 17: -27, 21: -40, 24: -75 };
  for (const student of everyone.filter((item) => item.id > 4)) {
    const amount = classById.get(student.classId).stage.startsWith("Educação Infantil") ? 520 : 480;
    const discount = student.id % 7 === 0 ? 48 : 0;
    const net = amount - discount;
    plans.push({ id: planId, studentId: student.id, student: student.name, monthlyAmount: amount, dueDay: 10, discountAmount: discount, startCompetence: "2026-01", status: "Ativo" });
    for (let month = 1; month <= 4; month += 1) {
      const due = shiftIsoDate(todayIso, -(30 * month + 30));
      bills.push({ id: billId, studentId: student.id, student: student.name, planId, competence: due.slice(0, 7), category: "Mensalidade", reference: "Mensalidade · paga em dia (demonstração)", due, amount: net, paidAmount: net, status: "Recebido" });
      payments.push({ id: paymentId, chargeId: billId, studentId: student.id, student: student.name, amount: net, paidAt: due, method: month % 2 ? "PIX" : "Boleto", note: "Pagamento de demonstração" });
      billId += 1; paymentId += 1;
    }
    const overdue = overdueOffsets[student.id];
    const due = shiftIsoDate(todayIso, overdue ?? 6);
    bills.push({
      id: billId, studentId: student.id, student: student.name, planId, competence: due.slice(0, 7), category: "Mensalidade",
      reference: overdue ? "Mensalidade · atrasada (demonstração)" : "Mensalidade · a vencer (demonstração)",
      due, amount: net, paidAmount: 0, status: "Em aberto",
    });
    billId += 1; planId += 1;
  }
  return { plans, bills, payments };
}

function documentsFor(todayIso) {
  const at = (offset, hour) => shiftIsoDate(todayIso, offset) + "T" + hour + ":00:00.000Z";
  const doc = (key, studentId, classId, documentType, status, extra = {}) => ({
    id: "demo-doc-" + key, schoolId: "pincelmagico", studentId, classId, documentType, status,
    createdAt: at(-20, "12"), deliveredAt: null, reviewedAt: null, reviewedBy: null, reasonCode: null, ...extra,
  });
  const delivered = { deliveredAt: at(-10, "14") };
  const verified = { ...delivered, reviewedAt: at(-8, "15"), reviewedBy: "secretaria-demo" };
  return [
    doc("lucas-birth", 2, 3, "birth_certificate", "verified", verified),
    doc("lucas-identity", 2, 3, "identity_document", "received", delivered),
    doc("lucas-address", 2, 3, "proof_of_address", "pending"),
    doc("lucas-health", 2, 3, "health_record", "correction_requested", { ...verified, reasonCode: "illegible" }),
    doc("sofia-birth", 3, 4, "birth_certificate", "verified", verified),
    doc("sofia-identity", 3, 4, "identity_document", "verified", verified),
    doc("sofia-address", 3, 4, "proof_of_address", "verified", verified),
    doc("sofia-health", 3, 4, "health_record", "verified", verified),
  ];
}

function messagesFor(todayIso) {
  const label = (offset) => shiftIsoDate(todayIso, offset).split("-").reverse().join("/");
  return [
    { id: 2, sender: "Responsável de Lucas Nogueira (demonstração)", subject: "Declaração de matrícula", message: "Preciso de uma declaração de matrícula para o plano de saúde.", status: "Respondida", date: label(-3), response: "A declaração fica pronta na secretaria a partir de amanhã.", answeredAt: shiftIsoDate(todayIso, -2) + "T13:30:00.000Z" },
    { id: 3, sender: "Responsável de Sofia Ribeiro (demonstração)", subject: "Justificativa de falta", message: "Sofia faltou ontem por causa de uma consulta médica.", status: "Recebida", date: label(-1) },
    { id: 4, sender: "Responsável de Pedro Lima (demonstração)", subject: "Mensalidade em atraso", message: "Gostaria de conversar sobre parcelar o valor em aberto.", status: "Recebida", date: label(0) },
    { id: 5, sender: "Responsável de Helena Prado (demonstração)", subject: "Horário integral", message: "Haverá vaga em período integral no próximo ano?", status: "Recebida", date: label(-2) },
  ];
}

function schoolExtrasFor(todayIso) {
  const at = (offset) => shiftIsoDate(todayIso, offset);
  const notice = (id, title, body, offset, audience, category, requiresAcknowledgement = false) => ({
    id, title, body, date: at(offset).split("-").reverse().join("/"), audience, category, requiresAcknowledgement, acknowledgements: [],
  });
  return {
    notices: [
      notice(4, "Reunião de pais e mestres", "Encontro para apresentar o balanço do bimestre e combinar o próximo período. Confirme a ciência.", -1, "Todas as turmas", "Reunião", true),
      notice(5, "Passeio pedagógico (exemplo)", "Exemplo de comunicado de passeio. No sistema real, a família autoriza e paga pelo portal.", -2, "4º ano · Turma A", "Evento", true),
      notice(6, "Mensalidade de dezembro", "A mensalidade vence no dia 10. A segunda via fica disponível na área da família.", -3, "Todas as turmas", "Financeiro"),
      notice(7, "Aula remanejada", "O professor de Ciências estará ausente amanhã; a aula será reposta na semana seguinte.", 0, "5º ano · Turma B", "Urgente"),
      notice(8, "Entrega de boletins", "Os boletins do 4º bimestre ficam disponíveis no portal na data indicada na agenda.", -4, "Todas as turmas", "Pedagógico"),
    ],
    materials: [
      { id: 4, title: "Roteiro de produção de texto", subject: "Língua Portuguesa", subjectId: 1, description: "Escolha um tema e escreva um pequeno texto com começo, meio e fim.", classId: 3, className: "4º ano · Turma A" },
      { id: 5, title: "Experimento: a germinação", subject: "Ciências", subjectId: 3, description: "Acompanhe o feijão no algodão e registre as mudanças por cinco dias.", classId: 4, className: "5º ano · Turma B" },
      { id: 6, title: "Tabuada em jogo", subject: "Matemática", subjectId: 2, description: "Jogo de cartas para treinar a tabuada com a família.", classId: 2, className: "3º ano · Turma A" },
    ],
    events: [
      { id: 3, title: "Reunião de pais e mestres", date: at(5), time: "18:30", audience: "Todas as turmas", description: "Balanço do bimestre e combinados para o próximo período." },
      { id: 4, title: "Feira de ciências", date: at(9), time: "09:00", audience: "Todas as turmas", description: "Apresentação dos experimentos das turmas." },
      { id: 5, title: "Passeio pedagógico (exemplo)", date: at(12), time: "08:00", audience: "4º ano · Turma A", description: "Saída com autorização da família." },
      { id: 6, title: "Entrega de boletins", date: at(14), time: "08:00", audience: "Todas as turmas", description: "Boletins do 4º bimestre disponíveis no portal." },
      { id: 7, title: "Festa de encerramento", date: at(16), time: "17:00", audience: "Todas as turmas", description: "Apresentações das turmas e confraternização." },
    ],
    tasks: [
      { id: 4, title: "Resumo do livro lido", subject: "Língua Portuguesa", subjectId: 1, due: at(6), done: false, classId: 2, className: "3º ano · Turma A" },
      { id: 5, title: "Problemas de divisão", subject: "Matemática", subjectId: 2, due: at(8), done: false, classId: 3, className: "4º ano · Turma A" },
      { id: 6, title: "Mapa do bairro", subject: "Geografia", subjectId: 5, due: at(10), done: false, classId: 4, className: "5º ano · Turma B" },
      { id: 7, title: "Linha do tempo da família", subject: "História", subjectId: 4, due: at(14), done: false, classId: 2, className: "3º ano · Turma A" },
    ],
  };
}

function submissionsFor(todayIso) {
  const sub = (id, taskId, studentId, classId, status, offset, feedback = "") => ({
    id, taskId, studentId, classId, className: classById.get(classId).name, status,
    submittedAt: status === "Pendente" ? "" : shiftIsoDate(todayIso, offset) + "T15:00:00.000Z", feedback,
  });
  return [
    sub(1, 1, 5, 2, "Entregue", -1), sub(2, 1, 6, 2, "Corrigida", -3, "Muito bem! Capriche na pontuação."),
    sub(3, 1, 7, 2, "Entregue", -1), sub(4, 1, 8, 2, "Pendente", 0), sub(5, 1, 9, 2, "Atrasada", -1),
    sub(6, 2, 10, 3, "Entregue", -1), sub(7, 2, 11, 3, "Corrigida", -2, "Ótima estratégia."),
    sub(8, 3, 14, 4, "Entregue", -2),
  ];
}

function journalFor(todayIso) {
  const at = (offset) => shiftIsoDate(todayIso, offset);
  const entry = (id, classId, subjectId, offset, content, activities, homework) => ({
    id, classId, className: classById.get(classId).name, subjectId, subject: subjects[subjectId],
    teacherId: 1, teacher: "Marina Costa", lessonDate: at(offset), content, activities, homework, notes: "",
    createdAt: at(offset) + "T18:00:00.000Z", updatedAt: at(offset) + "T18:00:00.000Z", revision: 1, revisionHistory: [],
  });
  return [
    entry(1, 2, 1, -1, "Leitura de uma fábula e identificação dos personagens.", "Roda de leitura e reconto oral.", "Escrever três frases sobre a moral da história."),
    entry(2, 2, 2, -2, "Introdução à multiplicação por agrupamento.", "Jogo com tampinhas e desenhos de grupos.", "Fazer a ficha 12."),
    entry(3, 3, 1, -1, "Elementos do texto narrativo.", "Produção coletiva de um conto.", "Reescrever o conto com um final diferente."),
    entry(4, 4, 3, -3, "Ciclo de vida das plantas.", "Observação do feijão plantado na semana anterior.", "Anotar o crescimento no caderno."),
    entry(5, 3, 2, -4, "Problemas de divisão com resto.", "Resolução em duplas com material dourado.", "Lista de 5 problemas."),
  ];
}

const books = [
  { id: 4, title: "Marcelo, marmelo, martelo", author: "Ruth Rocha", status: "Disponível", borrower: "—" },
  { id: 5, title: "O menino maluquinho", author: "Ziraldo", status: "Emprestado", borrower: "Davi Albuquerque" },
  { id: 6, title: "Ou isto ou aquilo", author: "Cecília Meireles", status: "Disponível", borrower: "—" },
  { id: 7, title: "Chapeuzinho Amarelo", author: "Chico Buarque", status: "Emprestado", borrower: "Alice Monteiro" },
  { id: 8, title: "Menina bonita do laço de fita", author: "Ana Maria Machado", status: "Disponível", borrower: "—" },
  { id: 9, title: "Flicts", author: "Ziraldo", status: "Emprestado", borrower: "Arthur Mendes" },
];
const assets = [
  { id: 4, name: "Kit de robótica educacional", location: "Sala de informática", status: "Em uso" },
  { id: 5, name: "Ar-condicionado da Sala 6", location: "4º ano", status: "Em manutenção" },
  { id: 6, name: "Quadra poliesportiva", location: "Área externa", status: "Em uso" },
  { id: 7, name: "Estantes da biblioteca", location: "Biblioteca", status: "Em uso" },
  { id: 8, name: "Bebedouros", location: "Pátio", status: "Revisão programada" },
];
const plans = [
  { id: 3, title: "Alimentação saudável", className: "G5 · Turma A", area: "Educação Infantil", status: "Em andamento" },
  { id: 4, title: "Sequência de alfabetização", className: "1º ano · Turma A", area: "Língua Portuguesa", status: "Em andamento" },
  { id: 5, title: "Feira de ciências", className: "4º ano · Turma A", area: "Ciências", status: "Planejado" },
];

/** Monta todos os dados fictícios extras da demonstração (relativos a `todayIso`). */
export function buildDemoWorld(todayIso) {
  const everyone = [...BASE_STUDENTS.map((item) => ({ ...item })), ...students];
  const receivables = buildDemoReceivablesSeed(todayIso);
  const billing = billingFor(todayIso, everyone);
  const assessments = assessmentsFor(todayIso);
  const school = schoolExtrasFor(todayIso);
  return {
    school,
    operations: {
      classes: DEMO_CLASSES.map((item) => ({ ...item })),
      students,
      staff,
      enrollments,
      attendance: attendanceFor(todayIso, everyone),
      taskSubmissions: submissionsFor(todayIso),
      lessonJournal: journalFor(todayIso),
      demoDocumentChecklist: documentsFor(todayIso),
      billingPlans: [...receivables.billingPlans, ...billing.plans],
      bills: [...receivables.bills, ...billing.bills],
      payments: [...receivables.payments, ...billing.payments],
      assessments,
      grades: gradesFor([{ id: 1, classId: 2 }, { id: 2, classId: 2 }, { id: 3, classId: 2 }, ...assessments], everyone),
      books, assets, plans,
      messages: messagesFor(todayIso),
      collectionActions: buildDemoCollectionActions(todayIso),
      admissionLeads: buildDemoAdmissionLeads(todayIso),
    },
  };
}

/** Une base + mocks por id; o mock substitui o registro base de mesmo id. */
export function composeDemoData(base, extras) {
  const result = { ...base };
  for (const [key, items] of Object.entries(extras)) {
    const current = Array.isArray(base[key]) ? base[key] : [];
    const incoming = new Map(items.map((item) => [item.id, item]));
    const merged = current.map((item) => incoming.has(item.id) ? incoming.get(item.id) : item);
    const seen = new Set(merged.map((item) => item.id));
    for (const item of items) if (!seen.has(item.id)) merged.push(item);
    result[key] = merged;
  }
  return result;
}
