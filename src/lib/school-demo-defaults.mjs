import { buildDemoReceivablesSeed } from "./school-collections.mjs";
import { buildDemoAdmissionLeads } from "./school-admissions.mjs";
import { buildDemoWorld, composeDemoData } from "./school-demo-mocks.mjs";
import { buildDemoSchoolEvents } from "./school-events.mjs";

const seedToday = new Date().toLocaleDateString("en-CA");
const demoReceivables = buildDemoReceivablesSeed(seedToday);
const demoWorld = buildDemoWorld(seedToday);
const baseSchoolData = {
  schoolSlug: "pincelmagico",
  notices: [
    { id: 1, title: "Bem-vindos ao portal demonstrativo", body: "Este espaço apresenta como a escola poderá compartilhar informações com as famílias.", date: "Hoje", audience: "Todas as turmas", category: "Geral", requiresAcknowledgement: false, acknowledgements: [] },
    { id: 2, title: "Projeto de leitura", body: "Exemplo de comunicado: acompanhe as atividades de leitura da turma nesta área.", date: "Ontem", audience: "3º ano · Turma A", category: "Pedagógico", requiresAcknowledgement: false, acknowledgements: [] },
    { id: 3, title: "Reunião com as famílias", body: "Encontro demonstrativo para conversar sobre o encerramento do período e as próximas atividades.", date: "09/12/2026", audience: "3º ano · Turma A", category: "Reunião", requiresAcknowledgement: true, acknowledgements: [] },
  ],
  materials: [
    { id: 1, title: "Caderno de leitura", subject: "Língua Portuguesa", subjectId: 1, description: "Leia o texto escolhido em sala e registre três ideias principais.", classId: 2, className: "3º ano · Turma A" },
    { id: 2, title: "Desafios com números", subject: "Matemática", subjectId: 2, description: "Pratique adição e subtração usando situações do cotidiano.", classId: 2, className: "3º ano · Turma A" },
    { id: 3, title: "Pequenos exploradores", subject: "Ciências", subjectId: 3, description: "Observe uma planta e descreva o que ela precisa para crescer.", classId: 2, className: "3º ano · Turma A" },
  ],
  events: [
    { id: 1, title: "Roda de leitura", date: "2026-12-08", time: "09:00", audience: "3º ano · Turma A", description: "Momento de leitura compartilhada na sala." },
    { id: 2, title: "Encontro de encerramento", date: "2026-12-19", time: "10:00", audience: "Todas as turmas", description: "Atividade coletiva demonstrativa de encerramento." },
  ],
  tasks: [
    { id: 1, title: "Leitura e interpretação", subject: "Língua Portuguesa", subjectId: 1, due: "2026-12-12", done: false, classId: 2, className: "3º ano · Turma A" },
    { id: 2, title: "Desafios de matemática", subject: "Matemática", subjectId: 2, due: "2026-12-15", done: false, classId: 3, className: "4º ano · Turma A" },
    { id: 3, title: "Conhecendo a natureza", subject: "Ciências", subjectId: 3, due: "2026-12-18", done: false, classId: 4, className: "5º ano · Turma B" },
  ],
};

const baseOperationsData = {
  classes: [
    { id: 1, name: "2º ano · Turma B", stage: "Ensino Fundamental · Anos iniciais", year: 2026, shift: "A definir", room: "A definir", capacity: 20, status: "Ativa" },
    { id: 2, name: "3º ano · Turma A", stage: "Ensino Fundamental · Anos iniciais", year: 2026, shift: "A definir", room: "A definir", capacity: 20, status: "Ativa" },
    { id: 3, name: "4º ano · Turma A", stage: "Ensino Fundamental · Anos iniciais", year: 2026, shift: "A definir", room: "A definir", capacity: 20, status: "Ativa" },
    { id: 4, name: "5º ano · Turma B", stage: "Ensino Fundamental · Anos iniciais", year: 2026, shift: "A definir", room: "A definir", capacity: 20, status: "Ativa" },
  ],
  students: [
    {
      id: 1, name: "Clara Matos", classId: 2, className: "3º ano · Turma A", status: "Ativa",
      profile: {
        cpf: "", identityDocument: "", birthDate: "2017-04-12",
        address: "Endereço fictício de demonstração · Salvador/BA",
        health: {
          allergies: "Não informado no cadastro de demonstração",
          medications: "Não informado no cadastro de demonstração",
          healthPlan: "", bloodType: "", specialNeeds: "",
          notes: "Exemplo fictício. Atualizar somente após confirmação da família.",
        },
        emergencyContacts: [
          { id: 1, name: "Ana Matos", relationship: "Mãe", phone: "(71) 0000-0001" },
          { id: 2, name: "Carlos Matos", relationship: "Avô", phone: "(71) 0000-0002" },
        ],
        authorizedPickup: ["Ana Matos · Mãe", "Carlos Matos · Avô"],
        imageConsentStatus: "not_requested",
        imageConsentUpdatedAt: null,
      },
    },
    { id: 2, name: "Lucas Nogueira", classId: 3, className: "4º ano · Turma A", status: "Ativo" },
    { id: 3, name: "Sofia Ribeiro", classId: 4, className: "5º ano · Turma B", status: "Ativa" },
    { id: 4, name: "Pedro Lima", classId: 1, className: "2º ano · Turma B", status: "Ativo" },
  ],
  staff: [
    { id: 1, name: "Marina Costa", role: "Docente · Anos iniciais", status: "Ativa", assignedClassIds: [2, 3, 4] },
    { id: 2, name: "Rafael Santos", role: "Coordenação pedagógica", status: "Ativo", assignedClassIds: [2, 3, 4] },
    { id: 3, name: "Beatriz Alves", role: "Secretaria escolar", status: "Ativa" },
  ],
  enrollments: [
    { id: 1, name: "Estudante demonstração 05", stage: "Ensino Fundamental", classId: 2, className: "3º ano · Turma A", status: "Em análise", documents: "2 de 4", documentsRequired: 4, documentsReceived: 2 },
    { id: 2, name: "Estudante demonstração 06", stage: "Educação Infantil", className: "A definir", status: "Aguardando documentos", documents: "1 de 4", documentsRequired: 4, documentsReceived: 1 },
    { id: 3, name: "Estudante demonstração 07", stage: "Ensino Fundamental", className: "A definir", status: "Pré-matrícula", documents: "0 de 4", documentsRequired: 4, documentsReceived: 0 },
  ],
  attendance: [
    { id: 1, studentId: 1, student: "Clara Matos", classId: 2, className: "3º ano · Turma A", date: "", status: "Presente" },
    { id: 2, studentId: 2, student: "Lucas Nogueira", classId: 3, className: "4º ano · Turma A", date: "", status: "Presente" },
    { id: 3, studentId: 3, student: "Sofia Ribeiro", classId: 4, className: "5º ano · Turma B", date: "", status: "Falta justificada" },
  ],
  taskSubmissions: [],
  lessonJournal: [],
  documents: [],
  demoDocumentChecklist: [
    { id: "demo-doc-clara-birth", schoolId: "pincelmagico", studentId: 1, classId: 2, documentType: "birth_certificate", status: "pending", createdAt: "2026-12-01T12:00:00.000Z", deliveredAt: null, reviewedAt: null, reviewedBy: null, reasonCode: null },
    { id: "demo-doc-clara-identity", schoolId: "pincelmagico", studentId: 1, classId: 2, documentType: "identity_document", status: "pending", createdAt: "2026-12-01T12:05:00.000Z", deliveredAt: null, reviewedAt: null, reviewedBy: null, reasonCode: null },
    { id: "demo-doc-clara-address", schoolId: "pincelmagico", studentId: 1, classId: 2, documentType: "proof_of_address", status: "pending", createdAt: "2026-12-01T12:10:00.000Z", deliveredAt: null, reviewedAt: null, reviewedBy: null, reasonCode: null },
    { id: "demo-doc-clara-health", schoolId: "pincelmagico", studentId: 1, classId: 2, documentType: "health_record", status: "pending", createdAt: "2026-12-01T12:15:00.000Z", deliveredAt: null, reviewedAt: null, reviewedBy: null, reasonCode: null },
  ],
  auditEvents: [],
  collectionActions: [],
  admissionLeads: buildDemoAdmissionLeads(seedToday),
  bills: [
    { id: 1, studentId: 1, student: "Clara Matos", planId: 1, competence: "2026-12", category: "Mensalidade", reference: "Mensalidade · Demonstração", due: "2026-12-10", amount: 480, paidAmount: 0, status: "Em aberto" },
    { id: 2, studentId: 2, student: "Lucas Nogueira", category: "Material", reference: "Material · Demonstração", due: "2026-12-05", amount: 120, paidAmount: 120, status: "Recebido" },
    { id: 3, studentId: 3, student: "Sofia Ribeiro", planId: 2, competence: "2026-12", category: "Mensalidade", reference: "Mensalidade · Demonstração", due: "2026-12-10", amount: 480, paidAmount: 0, status: "Em aberto" },
    ...demoReceivables.bills,
  ],
  billingPlans: [
    { id: 1, studentId: 1, student: "Clara Matos", monthlyAmount: 480, dueDay: 10, discountAmount: 0, startCompetence: "2026-01", status: "Ativo" },
    { id: 2, studentId: 3, student: "Sofia Ribeiro", monthlyAmount: 480, dueDay: 10, discountAmount: 0, startCompetence: "2026-01", status: "Ativo" },
    ...demoReceivables.billingPlans,
  ],
  payments: [...demoReceivables.payments],
  academicTerms: [
    { id: 1, label: "4º Bimestre 2026 · Demonstração", year: 2026, startDate: "2026-10-01", endDate: "2026-12-18", status: "Em andamento" },
  ],
  subjects: [
    { id: 1, name: "Língua Portuguesa", stage: "Ensino Fundamental", weeklyHours: 5, status: "Ativa" },
    { id: 2, name: "Matemática", stage: "Ensino Fundamental", weeklyHours: 5, status: "Ativa" },
    { id: 3, name: "Ciências", stage: "Ensino Fundamental", weeklyHours: 3, status: "Ativa" },
    { id: 4, name: "História", stage: "Ensino Fundamental", weeklyHours: 2, status: "Ativa" },
    { id: 5, name: "Geografia", stage: "Ensino Fundamental", weeklyHours: 2, status: "Ativa" },
  ],
  assessments: [
    { id: 1, title: "Avaliação de leitura", subjectId: 1, className: "3º ano · Turma A", termId: 1, date: "2026-10-20", weight: 1, status: "Aplicada" },
    { id: 2, title: "Produção textual", subjectId: 1, className: "3º ano · Turma A", termId: 1, date: "2026-11-10", weight: 1.5, status: "Aplicada" },
    { id: 3, title: "Resolução de problemas", subjectId: 2, className: "3º ano · Turma A", termId: 1, date: "2026-11-18", weight: 2, status: "Aplicada" },
    { id: 4, title: "Experiência e observação", subjectId: 3, className: "3º ano · Turma A", termId: 1, date: "2026-12-08", weight: 1, status: "Planejada" },
  ],
  grades: [
    { id: 1, assessmentId: 1, studentId: 1, score: 8.5, feedback: "Boa compreensão do texto.", updatedAt: "2026-10-22" },
    { id: 2, assessmentId: 2, studentId: 1, score: 7.5, feedback: "Desenvolver a organização das ideias.", updatedAt: "2026-11-12" },
    { id: 3, assessmentId: 3, studentId: 1, score: 9, feedback: "Excelente estratégia de resolução.", updatedAt: "2026-11-20" },
  ],
  books: [
    { id: 1, title: "O pequeno príncipe", author: "Antoine de Saint-Exupéry", status: "Disponível", borrower: "—" },
    { id: 2, title: "Contos brasileiros", author: "Coletânea", status: "Emprestado", borrower: "Clara Matos" },
    { id: 3, title: "A bolsa amarela", author: "Lygia Bojunga", status: "Disponível", borrower: "—" },
  ],
  assets: [
    { id: 1, name: "Computadores do laboratório", location: "Sala de informática", status: "Em uso" },
    { id: 2, name: "Projetor multimídia", location: "Coordenação", status: "Em uso" },
    { id: 3, name: "Equipamento da piscina", location: "Área externa", status: "Revisão programada" },
  ],
  plans: [
    { id: 1, title: "Plano de leitura e interpretação", className: "3º ano · Turma A", area: "Língua Portuguesa", status: "Em andamento" },
    { id: 2, title: "Projeto de cultura e território", className: "5º ano · Turma B", area: "Interdisciplinar", status: "Planejado" },
  ],
  messages: [
    { id: 1, sender: "Responsável de demonstração", subject: "Solicitação de informações", message: "Gostaria de receber orientações sobre o calendário escolar.", status: "Recebida", date: "" },
  ],
};

// SSOT: a base acima guarda os registros originais; school-demo-mocks.mjs acrescenta o cenário completo (por id).
export const initialSchoolData = Object.freeze(composeDemoData(baseSchoolData, demoWorld.school));
const composedOperations = composeDemoData(baseOperationsData, demoWorld.operations);
export const initialOperationsData = Object.freeze({
  ...composedOperations,
  schoolEvents: buildDemoSchoolEvents(seedToday, composedOperations.students),
});
