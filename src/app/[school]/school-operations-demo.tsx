"use client";

import { formatDateBR } from "@/lib/format";
import SchoolPaymentCheckout from "./school-payment-checkout";
import { DemoViewerSelect, useDemoViewerStudentId } from "./demo-viewer";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import styles from "@/components/portal/ui.module.css";
import PortalShell, { initialsFrom, type PortalNavItem } from "@/components/portal/portal-shell";
import StatusPill from "@/components/portal/status-pill";
import { Icon, type IconName } from "@/components/icon";
import { getPortalAreaByRole } from "@/lib/portal-areas";
import { SCHOOL_PROFILE } from "@/lib/school-profile";
import SchoolAcademicFinancePanel from "./school-academic-finance-panel";
import SchoolAttendancePanel from "./school-attendance-panel";
import SchoolCollectionsPanel from "./school-collections-panel";
import SchoolAdmissionsPanel from "./school-admissions-panel";
import SchoolEventsPanel from "./school-events-panel";
import StudentProfileDemo from "./portal/student-profile-demo";
import SchoolDocumentChecklistDemo from "./portal/school-document-checklist-demo";
import { assignStudentToClass, confirmSchoolEnrollment, createSchoolClass as createSchoolClassRecord, setSchoolClassStatus } from "@/lib/school-registry.mjs";
import type { SchoolRole, SchoolOperationsData, SchoolDemoData, SchoolTask, SchoolNotice, SchoolStudentProfile } from "@/lib/school-domain";
import { calculateChargeBalance, calculateReportCard, generateMonthlyCharges, registerPayment, upsertGrade } from "@/lib/school-academic-finance.mjs";
import { initialOperationsData, initialSchoolData } from "@/lib/school-demo-defaults.mjs";
import { SCHOOL_DEMO_STORAGE_KEY, ensureSchoolDemoStore, parseSchoolDemoStore, writeSchoolDemoSection } from "@/lib/school-demo-store.mjs";
import { acknowledgeSchoolNotice, getVisibleSchoolNotices, isSchoolNoticeAcknowledged, markFamilyMessageAnswered } from "@/lib/school-communication.mjs";
import { appendSchoolAuditEvent } from "@/lib/school-audit-log.mjs";
import { summarizeDelinquency } from "@/lib/school-collections.mjs";
import { SchoolHomeInsights } from "./school-home-insights";
import { summarizeAdmissions } from "@/lib/school-admissions.mjs";
import { mergeDemoSchoolDocumentSeeds, registerDemoSchoolDocumentDelivery, reviewDemoSchoolDocument } from "@/lib/school-document-checklist.mjs";

type Role = Exclude<SchoolRole, "teacher" | "student">;
type Tab = "inicio" | "matriculas" | "estudantes" | "ficha" | "equipe" | "turmas" | "frequencia" | "disciplinas" | "pedagogico" | "atividades" | "avaliacoes" | "boletim" | "financeiro" | "mensalidades" | "biblioteca" | "patrimonio" | "comunicacao" | "documentos" | "relatorios" | "cobranca" | "captacao" | "eventos";
type DemoData = SchoolOperationsData;

const today = () => new Date().toLocaleDateString("en-CA");
const dateLabel = () => new Intl.DateTimeFormat("pt-BR").format(new Date());
const initialData = initialOperationsData as DemoData;

const tabInfo: Record<Tab, { label: string; title: string; description: string; icon: IconName }> = {
  inicio: { label: "Visão geral", title: "Painel da escola", description: "Acompanhe os principais fluxos escolares em um só lugar.", icon: "home" },
  matriculas: { label: "Matrículas", title: "Matrículas e inscrições", description: "Organize pré-matrículas, análise, documentos e confirmação de vagas.", icon: "file" },
  estudantes: { label: "Estudantes", title: "Cadastro de estudantes", description: "Consulte a base demonstrativa e organize vínculos com turmas.", icon: "students" },
  ficha: { label: "Ficha do aluno", title: "Ficha do estudante", description: "Identificação, saúde, contatos de emergência e autorizações.", icon: "file" },
  equipe: { label: "Equipe", title: "Equipe escolar", description: "Visualize profissionais e suas áreas de atuação.", icon: "users" },
  turmas: { label: "Turmas", title: "Turmas e organização", description: "Consulte agrupamentos, etapas e capacidade pedagógica.", icon: "grid" },
  frequencia: { label: "Frequência", title: "Frequência escolar", description: "Registre presenças e acompanhe ausências por turma.", icon: "clipboard" },
  disciplinas: { label: "Disciplinas", title: "Matriz curricular", description: "Cadastre componentes curriculares, etapas e carga horária semanal.", icon: "book" },
  pedagogico: { label: "Pedagógico", title: "Coordenação pedagógica", description: "Acompanhe planos de ensino, projetos e pontos de atenção.", icon: "cap" },
  atividades: { label: "Atividades", title: "Atividades e calendário", description: "Consulte entregas e atividades distribuídas às turmas.", icon: "layers" },
  financeiro: { label: "Contas a receber", title: "Contas a receber", description: "Acompanhe cobranças avulsas, vencimentos e saldos em aberto.", icon: "receipt" },
  mensalidades: { label: "Mensalidades", title: "Planos e mensalidades", description: "Gerencie planos recorrentes, gere cobranças por competência e registre recebimentos demonstrativos.", icon: "money" },
  avaliacoes: { label: "Avaliações e notas", title: "Avaliações e lançamento de notas", description: "Organize instrumentos avaliativos por turma, disciplina e período e registre notas de 0 a 10.", icon: "check" },
  boletim: { label: "Boletim", title: "Boletim escolar", description: "Consulte médias ponderadas por disciplina, avaliações lançadas e pendências do período.", icon: "report" },
  biblioteca: { label: "Biblioteca", title: "Biblioteca e empréstimos", description: "Controle acervo, disponibilidade e devoluções.", icon: "library" },
  patrimonio: { label: "Patrimônio", title: "Estrutura e patrimônio", description: "Acompanhe recursos, ambientes e manutenção.", icon: "box" },
  comunicacao: { label: "Comunicação", title: "Comunicação com famílias", description: "Publique comunicados e acompanhe solicitações recebidas.", icon: "megaphone" },
  documentos: { label: "Documentos", title: "Documentação escolar", description: "Acompanhe checklists e pendências documentais.", icon: "folder" },
  cobranca: { label: "Cobrança", title: "Cobrança e inadimplência", description: "Veja quem está em atraso, o quanto antes agir e registre cada contato com as famílias.", icon: "money" },
  captacao: { label: "Captação", title: "Captação de alunos", description: "Acompanhe famílias interessadas, visitas, matrículas e vagas abertas por turma.", icon: "chart" },
  eventos: { label: "Eventos", title: "Eventos, passeios e formatura", description: "Organize passeios, formatura e festas: autorizações, pagamentos, tarefas e listas.", icon: "calendar" },
  relatorios: { label: "Relatórios", title: "Relatórios e indicadores", description: "Consulte indicadores e exporte relatórios demonstrativos.", icon: "chart" },
};

const tabsByRole: Record<Role, Tab[]> = {
  school_admin: ["inicio", "eventos", "captacao", "cobranca", "matriculas", "estudantes", "ficha", "equipe", "turmas", "frequencia", "disciplinas", "pedagogico", "atividades", "avaliacoes", "boletim", "financeiro", "mensalidades", "biblioteca", "patrimonio", "comunicacao", "documentos", "relatorios"],
  secretary: ["inicio", "eventos", "captacao", "matriculas", "estudantes", "ficha", "equipe", "turmas", "frequencia", "disciplinas", "boletim", "documentos", "comunicacao", "relatorios"],
  coordinator: ["inicio", "eventos", "turmas", "frequencia", "disciplinas", "pedagogico", "atividades", "avaliacoes", "boletim", "comunicacao", "relatorios"],
  guardian: ["inicio", "eventos", "estudantes", "ficha", "frequencia", "atividades", "boletim", "mensalidades", "documentos", "comunicacao"],
  finance: ["inicio", "cobranca", "financeiro", "mensalidades", "relatorios"],
  librarian: ["inicio", "biblioteca"],
  operations: ["inicio", "patrimonio"],
};
const demoPersona: Record<Role, string> = {
  school_admin: "Direção (demonstração)",
  secretary: "Secretaria (demonstração)",
  coordinator: "Coordenação (demonstração)",
  guardian: "Responsável (demonstração)",
  finance: "Financeiro (demonstração)",
  librarian: "Biblioteca (demonstração)",
  operations: "Operações (demonstração)",
};

export default function SchoolOperationsDemo({ role }: { role: Role }) {
  const [tab, setTab] = useState<Tab>("inicio");
  const [data, setData] = useState<DemoData>(initialData);
  const [sharedTasks, setSharedTasks] = useState<SchoolTask[]>(initialSchoolData.tasks as SchoolTask[]);
  const [sharedNotices, setSharedNotices] = useState<SchoolNotice[]>(initialSchoolData.notices as SchoolNotice[]);
  const [hydrated, setHydrated] = useState(false);
  const [notice, setNotice] = useState("");
  const [search, setSearch] = useState("");
  const [draftName, setDraftName] = useState("");
  const [draftDetail, setDraftDetail] = useState("");
  const [draftClass, setDraftClass] = useState("3º ano · Turma A");
  const [draftAmount, setDraftAmount] = useState("480");
  const [classNameDraft, setClassNameDraft] = useState("");
  const [classStage, setClassStage] = useState("Ensino Fundamental · Anos iniciais");
  const [classYear, setClassYear] = useState("2026");
  const [classShift, setClassShift] = useState("A definir");
  const [classRoom, setClassRoom] = useState("A definir");
  const [classCapacity, setClassCapacity] = useState("");
  const [draftAssignedClassIds, setDraftAssignedClassIds] = useState<number[]>([]);
  const [competence, setCompetence] = useState(today().slice(0, 7));
  const [planStudentId, setPlanStudentId] = useState("1");
  const [planAmount, setPlanAmount] = useState("480");
  const [planDueDay, setPlanDueDay] = useState("10");
  const [paymentChargeId, setPaymentChargeId] = useState("");
  const [paymentAmount, setPaymentAmount] = useState("");
  const [paymentMethod, setPaymentMethod] = useState("PIX");
  const [assessmentTitle, setAssessmentTitle] = useState("");
  const [assessmentSubjectId, setAssessmentSubjectId] = useState("1");
  const [assessmentClass, setAssessmentClass] = useState("3º ano · Turma A");
  const [assessmentTermId, setAssessmentTermId] = useState("1");
  const [assessmentDate, setAssessmentDate] = useState(today());
  const [assessmentWeight, setAssessmentWeight] = useState("1");
  const [gradeAssessmentId, setGradeAssessmentId] = useState("");
  const [gradeStudentId, setGradeStudentId] = useState("1");
  const [gradeScore, setGradeScore] = useState("");
  const [gradeFeedback, setGradeFeedback] = useState("");
  const [reportStudentId, setReportStudentId] = useState("1");
  const [reportTermId, setReportTermId] = useState("1");
  const [profileStudentId, setProfileStudentId] = useState(1);
  const [draftNoticeCategory, setDraftNoticeCategory] = useState("Geral");
  const [draftNoticeRequiresAcknowledgement, setDraftNoticeRequiresAcknowledgement] = useState(false);
  const [replyingMessageId, setReplyingMessageId] = useState<number | null>(null);
  const [replyDraft, setReplyDraft] = useState("");
  const [documentActionPending, setDocumentActionPending] = useState<string | null>(null);
  const guardianMode = role === "guardian";
  const [viewerStudentId] = useDemoViewerStudentId();
  const editable = !guardianMode;
  const allowedTabs = tabsByRole[role];

  useEffect(() => {
        const defaults = { school: initialSchoolData, operations: initialData };
    const snapshot = ensureSchoolDemoStore(localStorage, defaults) as { school: SchoolDemoData; operations: DemoData };
    const attendance = snapshot.operations.attendance.map((item) => ({ ...item, date: item.date || today() }));
    const messages = snapshot.operations.messages.map((item) => ({ ...item, date: item.date || dateLabel() }));
    const demoDocumentChecklist = mergeDemoSchoolDocumentSeeds(snapshot.operations.demoDocumentChecklist, initialData.demoDocumentChecklist);
    setData({ ...snapshot.operations, attendance, messages, demoDocumentChecklist } as DemoData);
    setSharedTasks(snapshot.school.tasks as SchoolTask[]);
    const storedNotices = snapshot.school.notices as SchoolNotice[];
    setSharedNotices([...storedNotices, ...(initialSchoolData.notices as SchoolNotice[]).filter((seed: SchoolNotice) => !storedNotices.some((item) => item.title === seed.title))] as SchoolNotice[]);
    setHydrated(true);
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    try {
      writeSchoolDemoSection(localStorage, "operations", data, { school: initialSchoolData, operations: initialData });
      setNotice("Alterações salvas nesta demonstração neste navegador.");
    } catch {
      setNotice("O navegador bloqueou o salvamento. Os dados permanecem apenas nesta sessão.");
    }
  }, [data, hydrated]);

  useEffect(() => {
    if (!hydrated) return;
    try { writeSchoolDemoSection(localStorage, "school", { tasks: sharedTasks, notices: sharedNotices }, { school: initialSchoolData, operations: initialData }); }
    catch { setNotice("Não foi possível salvar os dados demonstrativos."); }
  }, [sharedTasks, sharedNotices, hydrated]);

  useEffect(() => {
    const sync = (event: StorageEvent) => {
      if (event.key !== SCHOOL_DEMO_STORAGE_KEY || !event.newValue) return;
      try {
        const snapshot = parseSchoolDemoStore(event.newValue);
        if (!snapshot) return;
        setData({ ...snapshot.operations, demoDocumentChecklist: mergeDemoSchoolDocumentSeeds(snapshot.operations.demoDocumentChecklist, initialData.demoDocumentChecklist) } as DemoData);
        setSharedTasks(snapshot.school.tasks as SchoolTask[]);
        setSharedNotices(snapshot.school.notices as SchoolNotice[]);
      } catch { setNotice("Não foi possível sincronizar os dados demonstrativos."); }
    };
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, []);

  const viewerStudent = data.students.find((student) => student.id === viewerStudentId) ?? data.students[0];
  const visibleStudents = useMemo(
    () => guardianMode ? data.students.filter((student) => student.id === viewerStudentId) : data.students,
    [data.students, guardianMode, viewerStudentId],
  );
  const visibleAttendance = guardianMode ? data.attendance.filter((item) => item.studentId === viewerStudentId || (!Number.isSafeInteger(item.studentId) && item.student === viewerStudent?.name)) : data.attendance;
  const todayAttendance = visibleAttendance.filter((item) => item.date === today());
  const visibleTasks = guardianMode ? sharedTasks.filter((item) => item.className === viewerStudent?.className) : sharedTasks;
  const visibleBills = guardianMode ? data.bills.filter((item) => item.studentId === viewerStudentId || (!Number.isSafeInteger(item.studentId) && item.student === viewerStudent?.name)) : data.bills;
  const pendingEnrollments = data.enrollments.filter((item) => item.status !== "Matrícula confirmada").length;
  const markedToday = todayAttendance.filter((item) => ["Presente", "Falta", "Falta justificada", "Atrasado"].includes(item.status));
  const attendanceRate = markedToday.length
    ? Math.round(markedToday.filter((item) => item.status === "Presente").length / markedToday.length * 100)
    : 0;
  const openBills = data.bills.filter((item) => calculateChargeBalance(item) > 0).length;
  const activeClasses = data.classes.filter((item) => item.status === "Ativa");
  const reportStudent = data.students.find((item) => item.id === (guardianMode ? 1 : Number(reportStudentId))) ?? data.students[0];
  const reportCard = calculateReportCard({
    studentId: reportStudent?.id ?? 0,
    className: reportStudent?.className ?? "",
    termId: Number(reportTermId),
    assessments: data.assessments,
    grades: data.grades,
    subjects: data.subjects,
  });
  const canManageAcademic = role === "school_admin" || role === "coordinator";
  const canManageFinance = role === "school_admin" || role === "finance";
  const profileStudents = guardianMode ? visibleStudents : data.students;
  const selectedProfileStudent = profileStudents.find((student) => student.id === profileStudentId) ?? profileStudents[0] ?? null;
  const communicationNotices = guardianMode ? getVisibleSchoolNotices(sharedNotices, viewerStudent?.className ?? "") : sharedNotices;
  const communicationMessages = guardianMode
    ? data.messages.filter((item) => item.sender === "Responsável de demonstração" || Boolean(viewerStudent?.name && item.sender.includes(viewerStudent.name)))
    : data.messages;
  const documentActor = {
    userId: guardianMode ? "responsavel-demo" : role === "school_admin" ? "direcao-demo" : "secretaria-demo",
    role, status: "active", schoolSlug: SCHOOL_PROFILE.slug,
    linkedStudentIds: guardianMode ? [viewerStudentId] : [],
    studentProfileIds: [],
  };


  function update<K extends keyof DemoData>(key: K, id: number, patch: Partial<DemoData[K][number]>) {
    setData((current) => ({ ...current, [key]: current[key].map((item) => item.id === id ? { ...item, ...patch } : item) }));
  }

  function acknowledgeNotice(noticeId: number) {
    setSharedNotices((current) => acknowledgeSchoolNotice(current, noticeId, viewerStudentId, new Date().toISOString()) as SchoolNotice[]);
    setNotice("Ciência registrada nesta demonstração.");
  }

  async function changeDemoDocument(documentId: string, action: "deliver" | "verify" | "request_correction", reasonCode = "incomplete") {
    if (documentActionPending) return;
    setDocumentActionPending(documentId);
    try {
      const defaults = { school: initialSchoolData, operations: initialData };
      const snapshot = ensureSchoolDemoStore(localStorage, defaults);
      const documents = mergeDemoSchoolDocumentSeeds(snapshot.operations.demoDocumentChecklist, initialData.demoDocumentChecklist);
      const currentDocument = documents.find((item) => item.id === documentId);
      if (!currentDocument) throw new Error("Documento demonstrativo não localizado.");
      const actor = {
        userId: documentActor.userId,
        role,
        status: "active",
        schoolSlug: SCHOOL_PROFILE.slug,
        linkedStudentIds: guardianMode ? [viewerStudentId] : [],
        studentProfileIds: [],
      };
      const occurredAt = new Date().toISOString();
      const nextDocuments = action === "deliver"
        ? registerDemoSchoolDocumentDelivery(documents, documentId, actor, occurredAt)
        : reviewDemoSchoolDocument(
            documents,
            documentId,
            actor,
            action === "verify" ? "verified" : "correction_requested",
            occurredAt,
            action === "request_correction" ? reasonCode : null,
          );
      const updatedDocument = nextDocuments.find((item) => item.id === documentId);
      if (!updatedDocument) throw new Error("Não foi possível atualizar o documento demonstrativo.");
      const metadata = {
        studentId: currentDocument.studentId,
        ...(currentDocument.classId ? { classId: currentDocument.classId } : {}),
        documentId: currentDocument.id,
        documentType: currentDocument.documentType,
        status: updatedDocument.status,
        ...(updatedDocument.reasonCode ? { reasonCode: updatedDocument.reasonCode } : {}),
      };
      const auditEvents = await appendSchoolAuditEvent(snapshot.operations.auditEvents, {
        id: "evt-doc-" + Date.now() + "-" + Math.random().toString(36).slice(2, 8),
        schoolId: SCHOOL_PROFILE.slug,
        actorId: actor.userId,
        actorRole: role,
        eventType: action === "deliver" ? "document.registered" : "document.reviewed",
        entityType: "document",
        entityId: currentDocument.id,
        occurredAt,
        metadata,
      }, { expectedSchoolId: SCHOOL_PROFILE.slug });
      const saved = writeSchoolDemoSection(localStorage, "operations", {
        demoDocumentChecklist: nextDocuments,
        auditEvents,
      }, defaults);
      setData((current) => ({
        ...current,
        demoDocumentChecklist: saved.operations.demoDocumentChecklist as DemoData["demoDocumentChecklist"],
        auditEvents: saved.operations.auditEvents as DemoData["auditEvents"],
      }));
      setNotice(action === "deliver"
        ? "Entrega demonstrativa registrada para conferência. Nenhum arquivo foi enviado."
        : action === "verify"
          ? "Documento demonstrativo conferido e aprovado."
          : "Correção demonstrativa registrada no histórico.");
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Não foi possível atualizar o checklist demonstrativo.");
    } finally {
      setDocumentActionPending(null);
    }
  }

  function submitMessageReply(event: FormEvent<HTMLFormElement>, messageId: number) {
    event.preventDefault();
    const response = replyDraft.trim();
    if (!response) return;
    setData((current) => ({
      ...current,
      messages: markFamilyMessageAnswered(current.messages, messageId, new Date().toISOString(), response) as DemoData["messages"],
    }));
    setReplyingMessageId(null);
    setReplyDraft("");
    setNotice("Resposta registrada no histórico demonstrativo.");
  }

  function enrollmentDocumentCounts(enrollment: DemoData["enrollments"][number]) {
    const match = enrollment.documents.match(/^(\\d+)\\s+de\\s+(\\d+)$/i);
    return {
      required: enrollment.documentsRequired ?? (match ? Number(match[2]) : 4),
      received: enrollment.documentsReceived ?? (match ? Number(match[1]) : 0),
    };
  }

  function registerEnrollmentDocument(enrollment: DemoData["enrollments"][number]) {
    if (role !== "school_admin" && role !== "secretary") return;
    const { required, received } = enrollmentDocumentCounts(enrollment);
    if (received >= required) {
      setNotice("Todos os documentos desta pré-matrícula já foram registrados; aguarde a conferência.");
      return;
    }
    const nextReceived = Math.min(required, received + 1);
    update("enrollments", enrollment.id, {
      documentsRequired: required,
      documentsReceived: nextReceived,
      documents: nextReceived + " de " + required,
      status: nextReceived >= required ? "Aguardando conferência" : "Aguardando documentos",
    });
    setNotice("Recebimento demonstrativo registrado na pré-matrícula. Nenhum arquivo foi enviado.");
  }

  function advanceEnrollment(enrollment: DemoData["enrollments"][number]) {
    if (role !== "school_admin" && role !== "secretary") return;
    if (enrollment.status === "Matrícula confirmada") {
      setNotice("Esta matrícula já foi efetivada e possui vínculo com estudante.");
      return;
    }
    if (enrollment.status === "Pré-matrícula") {
      update("enrollments", enrollment.id, { status: "Em análise" });
      setNotice("Matrícula movida para análise da Secretaria.");
      return;
    }
    if (enrollment.status === "Em análise") {
      update("enrollments", enrollment.id, { status: "Aguardando documentos" });
      setNotice("Matrícula aguardando documentação.");
      return;
    }
    if (enrollment.status === "Aguardando documentos") {
      const { required, received } = enrollmentDocumentCounts(enrollment);
      if (received < required) {
        setNotice("Ainda faltam " + (required - received) + " documento(s) para conferência.");
        return;
      }
      update("enrollments", enrollment.id, { status: "Aguardando conferência" });
      setNotice("Documentação completa. A matrícula pode ser conferida e efetivada.");
      return;
    }
    if (enrollment.status === "Aguardando conferência") {
      let studentId = Date.now();
      while (data.students.some((student) => student.id === studentId)) studentId += 1;
      try {
        const result = confirmSchoolEnrollment(
          data.enrollments,
          data.students,
          data.classes,
          enrollment.id,
          studentId,
          today(),
        );
        setData((current) => ({ ...current, enrollments: result.enrollments, students: result.students }));
        setNotice("Matrícula efetivada. O estudante foi criado e vinculado à turma.");
      } catch (error) {
        setNotice(error instanceof Error ? error.message : "Não foi possível efetivar a matrícula.");
      }
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const name = draftName.trim();
    if (!name) return;
    const id = Date.now();
    const date = dateLabel();
    if (guardianMode && tab === "comunicacao") {
      if (!draftDetail.trim()) { setNotice("Escreva a mensagem antes de enviar."); return; }
      setData((current) => ({ ...current, messages: [...current.messages, { id, sender: "Responsável de demonstração", subject: name, message: draftDetail.trim(), status: "Recebida", date }] }));
    } else if (tab === "matriculas") {
      const schoolClass = data.classes.find((item) => item.name === draftClass && item.status === "Ativa");
      setData((current) => ({ ...current, enrollments: [...current.enrollments, { id, name, stage: draftDetail || "Ensino Fundamental", classId: schoolClass?.id, className: schoolClass?.name ?? "A definir", status: "Pré-matrícula", documents: "0 de 4", documentsRequired: 4, documentsReceived: 0 }] }));
    } else if (tab === "estudantes") {
      const schoolClass = data.classes.find((item) => item.name === draftClass && item.status === "Ativa");
      if (!schoolClass) { setNotice("Selecione uma turma ativa cadastrada."); return; }
      setData((current) => ({
        ...current,
        students: assignStudentToClass(
          [...current.students, { id, name, className: schoolClass.name, status: "Ativo" }],
          current.classes,
          id,
          schoolClass.id,
        ),
      }));
    } else if (tab === "equipe") {
      if (role !== "school_admin") return;
      const staffRole = draftDetail.trim();
      const isClassScoped = staffRole.toLocaleLowerCase("pt-BR").includes("docente") || staffRole.toLocaleLowerCase("pt-BR").includes("coordena");
      if (!staffRole || (isClassScoped && draftAssignedClassIds.length === 0)) {
        setNotice("Informe a função e, para Docente/Coordenação, selecione ao menos uma turma.");
        return;
      }
      setData((current) => ({
        ...current,
        staff: [...current.staff, {
          id, name, role: staffRole, status: "Ativa",
          ...(isClassScoped ? { assignedClassIds: [...new Set(draftAssignedClassIds)] } : {}),
        }],
      }));
      setDraftAssignedClassIds([]);
    } else if (tab === "pedagogico") {
      setData((current) => ({ ...current, plans: [...current.plans, { id, title: name, className: draftClass, area: draftDetail || "Interdisciplinar", status: "Planejado" }] }));
    } else if (tab === "comunicacao" && !guardianMode) {
      if (!draftDetail.trim()) { setNotice("Escreva o conteúdo do comunicado."); return; }
      setSharedNotices((current) => [...current, {
        id, title: name, body: draftDetail.trim(), audience: draftClass, date,
        category: draftNoticeCategory,
        requiresAcknowledgement: draftNoticeRequiresAcknowledgement,
        acknowledgements: [],
      }]);
    } else if (tab === "patrimonio") {
      setData((current) => ({ ...current, assets: [...current.assets, { id, name, location: draftDetail || "A definir", status: "Em uso" }] }));
    } else if (tab === "financeiro" && canManageFinance) {
      const amount = Number(draftAmount);
      if (!Number.isFinite(amount) || amount <= 0) { setNotice("Informe um valor maior que zero."); return; }
      const student = data.students.find((item) => item.name === name);
      setData((current) => ({ ...current, bills: [...current.bills, { id, studentId: student?.id, student: name, category: "Avulso", reference: draftDetail || "Lançamento demonstrativo", due: today(), amount, paidAmount: 0, status: "Em aberto" }] }));
    } else if (tab === "biblioteca" && (role === "school_admin" || role === "librarian")) {
      setData((current) => ({ ...current, books: [...current.books, { id, title: name, author: draftDetail || "Autoria não informada", status: "Disponível", borrower: "—" }] }));
    }
    setDraftName(""); setDraftDetail(""); if (tab === "financeiro") setDraftAmount("480");
    if (tab === "comunicacao") { setDraftNoticeCategory("Geral"); setDraftNoticeRequiresAcknowledgement(false); }
    setNotice("Registro adicionado à demonstração.");
  }

  function createSchoolClass(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (role !== "school_admin") return;
    const name = classNameDraft.trim();
    const year = Number(classYear);
    const capacity = classCapacity.trim() ? Number(classCapacity) : undefined;
    if (!name || !Number.isInteger(year) || year < 2000 || year > 2100 ||
        (capacity !== undefined && (!Number.isInteger(capacity) || capacity < 1 || capacity > 100))) {
      setNotice("Informe nome, ano letivo e capacidade válida (ou deixe capacidade em branco).");
      return;
    }
    if (data.classes.some((item) => item.name.toLocaleLowerCase("pt-BR") === name.toLocaleLowerCase("pt-BR") && item.year === year)) {
      setNotice("Já existe uma turma com esse nome neste ano letivo.");
      return;
    }
    setData((current) => ({
      ...current,
      classes: createSchoolClassRecord(current.classes, {
        id: Date.now(), name, stage: classStage, year, shift: classShift,
        room: classRoom.trim() || "A definir", capacity,
      }),
    }));
    setClassNameDraft("");
    setClassCapacity("");
    setNotice("Turma cadastrada no cadastro central da escola.");
  }

  function downloadReport() {
    const rows = [["Indicador", "Valor"], ["Estudantes demonstrativos", String(data.students.length)], ["Pré-matrículas em andamento", String(pendingEnrollments)], ["Frequência presente", `${attendanceRate}%`], ["Lançamentos em aberto", String(openBills)], ["Acervo de livros", String(data.books.length)]];
    const csv = "\uFEFF" + rows.map((row) => row.map((cell) => `"${cell.replaceAll('"', '""')}"`).join(";")).join("\r\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const anchor = document.createElement("a"); anchor.href = url; anchor.download = "relatorio-escolar-demonstrativo.csv"; anchor.click(); URL.revokeObjectURL(url);
  }

  function renderRecords() {
    const term = search.trim().toLocaleLowerCase("pt-BR");
    if (tab === "estudantes") return visibleStudents.filter((x) => `${x.name} ${x.className}`.toLocaleLowerCase("pt-BR").includes(term)).map((x) => <tr key={x.id}><td>{x.name}</td><td>{x.className}</td><td><StatusPill status={x.status} /></td></tr>);
    if (tab === "equipe") return data.staff.filter((x) => `${x.name} ${x.role}`.toLowerCase().includes(term)).map((x) => <tr key={x.id}><td>{x.name}</td><td>{x.role}</td><td><StatusPill status={x.status} /></td></tr>);
    if (tab === "matriculas") return data.enrollments.filter((x) => `${x.name} ${x.stage} ${x.status}`.toLowerCase().includes(term)).map((x) => <tr key={x.id}><td>{x.name}</td><td>{x.stage}</td><td>{x.status === "Matrícula confirmada" ? x.className : <select aria-label={"Turma da matrícula de " + x.name} value={x.classId ?? ""} onChange={(event) => { const selectedClass = activeClasses.find((item) => item.id === Number(event.target.value)); if (selectedClass) update("enrollments", x.id, { classId: selectedClass.id, className: selectedClass.name }); }}><option value="">A definir</option>{activeClasses.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select>}</td><td>{x.documents}</td><td><StatusPill status={x.status} /></td><td>{x.studentId ? `Estudante #${x.studentId}` : "Aguardando vínculo"}</td><td>{editable && x.status !== "Matrícula confirmada" && <div className={styles.replyActions}>{x.status === "Aguardando documentos" && <button className={styles.smallButton} onClick={() => registerEnrollmentDocument(x)}>Registrar recebimento demonstrativo</button>}<button className={styles.smallButton} onClick={() => advanceEnrollment(x)}>{x.status === "Aguardando conferência" ? "Efetivar matrícula" : "Avançar etapa"}</button></div>}</td></tr>);
    if (tab === "frequencia") return visibleAttendance.filter((x) => `${x.student} ${x.className}`.toLowerCase().includes(term)).map((x) => <tr key={x.id}><td>{x.student}</td><td>{x.className}</td><td>{formatDateBR(x.date)}</td><td><StatusPill status={x.status} /></td><td>{editable && <button className={styles.smallButton} onClick={() => update("attendance", x.id, { status: x.status === "Presente" ? "Falta" : "Presente" })}>Alternar presença</button>}</td></tr>);
    if (tab === "financeiro" || tab === "mensalidades") return visibleBills
      .filter((x) => tab !== "mensalidades" || x.category === "Mensalidade" || x.competence)
      .filter((x) => `${x.student} ${x.reference} ${x.competence ?? ""}`.toLowerCase().includes(term))
      .map((x) => <tr key={x.id}>
        <td>{x.student}</td><td>{x.reference}</td><td>{x.competence ? formatDateBR(x.competence) : "Avulso"}</td>
        <td>{formatDateBR(x.due)}</td><td>{x.amount.toLocaleString("pt-BR", { style: "currency", currency: "BRL" })}</td>
        <td>{calculateChargeBalance(x).toLocaleString("pt-BR", { style: "currency", currency: "BRL" })}</td>
        <td><StatusPill status={x.status} /></td>
        <td>{canManageFinance && calculateChargeBalance(x) > 0 && <button className={styles.smallButton} onClick={() => {
          const payment = registerPayment(data.bills, data.payments, { id: Date.now(), chargeId: x.id, amount: calculateChargeBalance(x), paidAt: today(), method: "Recebimento integral demonstrativo" });
          setData((current) => ({ ...current, bills: payment.bills, payments: payment.payments }));
          setNotice("Recebimento demonstrativo registrado no histórico.");
        }}>Receber saldo</button>}</td>
      </tr>);
    if (tab === "biblioteca") return data.books.filter((x) => `${x.title} ${x.author}`.toLowerCase().includes(term)).map((x) => <tr key={x.id}><td>{x.title}</td><td>{x.author}</td><td>{x.borrower}</td><td><StatusPill status={x.status} /></td><td>{(role === "school_admin" || role === "librarian") && <button className={styles.smallButton} onClick={() => update("books", x.id, { status: x.status === "Disponível" ? "Emprestado" : "Disponível", borrower: x.status === "Disponível" ? "Leitor de demonstração" : "—" })}>{x.status === "Disponível" ? "Emprestar" : "Registrar devolução"}</button>}</td></tr>);
    if (tab === "patrimonio") return data.assets.filter((x) => `${x.name} ${x.location}`.toLowerCase().includes(term)).map((x) => <tr key={x.id}><td>{x.name}</td><td>{x.location}</td><td><StatusPill status={x.status} /></td><td>{(role === "school_admin" || role === "operations") && <button className={styles.smallButton} onClick={() => update("assets", x.id, { status: x.status === "Em uso" ? "Em manutenção" : "Em uso" })}>Atualizar estado</button>}</td></tr>);
    if (tab === "pedagogico") return data.plans.filter((x) => `${x.title} ${x.className}`.toLowerCase().includes(term)).map((x) => <tr key={x.id}><td>{x.title}</td><td>{x.className}</td><td>{x.area}</td><td><StatusPill status={x.status} /></td><td>{role === "coordinator" && <button className={styles.smallButton} onClick={() => update("plans", x.id, { status: x.status === "Planejado" ? "Em andamento" : "Concluído" })}>Avançar plano</button>}</td></tr>);
    if (tab === "avaliacoes") return data.assessments.filter((x) => `${x.title} ${data.subjects.find((s) => s.id === x.subjectId)?.name ?? ""} ${x.className}`.toLowerCase().includes(term)).map((x) => <tr key={x.id}>
      <td>{x.title}</td><td>{data.subjects.find((s) => s.id === x.subjectId)?.name ?? "Disciplina indisponível"}</td><td>{x.className}</td>
      <td>{formatDateBR(x.date)}</td><td>{data.academicTerms.find((t) => t.id === x.termId)?.label ?? "Período não localizado"}</td><td><StatusPill status={x.status} /></td>
      <td><button className={styles.smallButton} onClick={() => { setGradeAssessmentId(String(x.id)); setTab("avaliacoes"); }}>Selecionar para lançar notas</button></td>
    </tr>);
    if (tab === "boletim") return reportCard.subjects.map((x) => <tr key={x.subjectId}>
      <td>{x.subject}</td><td>{x.completedAssessments}</td><td>{x.pendingAssessments}</td>
      <td>{x.average === null ? "Aguardando lançamento" : x.average.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
    </tr>);
    if (tab === "atividades") return visibleTasks.filter((x) => x.title.toLocaleLowerCase("pt-BR").includes(term)).map((x) => <tr key={x.id}><td>{x.title}</td><td>{x.className}</td><td>{formatDateBR(x.due)}</td><td><StatusPill status={x.done ? "Concluída" : "Pendente"} /></td></tr>);
    if (tab === "comunicacao") return sharedNotices.filter((x) => `${x.title} ${x.body}`.toLowerCase().includes(term)).map((x) => <tr key={x.id}><td>{x.title}</td><td>{x.body}</td><td>{x.audience}</td><td>{formatDateBR(x.date)}</td></tr>);
    if (tab === "turmas") return data.classes
      .filter((item) => `${item.name} ${item.stage} ${item.year} ${item.shift}`.toLocaleLowerCase("pt-BR").includes(term))
      .map((schoolClass) => {
        const count = data.students.filter((student) => student.classId === schoolClass.id || (!student.classId && student.className === schoolClass.name)).length;
        return <tr key={schoolClass.id}>
          <td>{schoolClass.name}</td><td>{schoolClass.stage}</td>
          <td>{count}{schoolClass.capacity ? ` / ${schoolClass.capacity}` : ""}</td>
          <td>{schoolClass.year}</td><td>{schoolClass.shift}</td><td>{schoolClass.room}</td>
          <td><StatusPill status={schoolClass.status} /></td>
          <td>{role === "school_admin" && <button className={styles.smallButton} onClick={() => {
            try {
              setData((current) => ({
                ...current,
                classes: setSchoolClassStatus(current.classes, current.students, schoolClass.id, schoolClass.status === "Ativa" ? "Inativa" : "Ativa"),
              }));
              setNotice("Situação da turma atualizada.");
            } catch (error) {
              setNotice(error instanceof Error ? error.message : "Não foi possível atualizar a turma.");
            }
          }}>{schoolClass.status === "Ativa" ? "Inativar" : "Reativar"}</button>}</td>
        </tr>;
      });
    return [];
  }

  const showForm = (editable && (["matriculas", "estudantes", "pedagogico", "comunicacao", "patrimonio"].includes(tab) || (tab === "financeiro" && canManageFinance) || (tab === "biblioteca" && (role === "school_admin" || role === "librarian")))) || (tab === "equipe" && role === "school_admin");
  const showTable = !["inicio", "relatorios", "mensalidades", "disciplinas", "avaliacoes", "boletim", "frequencia", "ficha", "comunicacao", "documentos", "cobranca", "captacao", "eventos"].includes(tab);

  const money = (value: number) => value.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
  const delinquency = summarizeDelinquency(data.bills, today());
  const admissions = summarizeAdmissions(data.admissionLeads);
  const delinquencyRateLabel = String(delinquency.delinquencyRate).replace(".", ",") + "%";
  const openBalance = visibleBills.reduce((total, bill) => total + calculateChargeBalance(bill), 0);
  const roleStats: { label: string; value: string; hint: string }[] = (() => {
    switch (role) {
      case "guardian":
        return [
          { label: "Turma", value: visibleStudents[0]?.className.split(" · ")[0] ?? "—", hint: visibleStudents[0]?.name ?? "Estudante vinculado" },
          { label: "Atividades pendentes", value: String(visibleTasks.filter((x) => !x.done).length), hint: "da turma do estudante" },
          { label: "Frequência de hoje", value: todayAttendance[0]?.status ?? "—", hint: "registro do dia" },
          { label: "Valor em aberto", value: money(openBalance), hint: "mensalidades e lançamentos" },
        ];
      case "finance":
        return [
          { label: "Valor vencido", value: money(delinquency.totalOverdue), hint: delinquency.studentsInArrears + " família(s) em atraso" },
          { label: "Inadimplência", value: delinquencyRateLabel, hint: "do valor cobrado até hoje" },
          { label: "Saldo a receber", value: money(data.bills.reduce((total, bill) => total + calculateChargeBalance(bill), 0)), hint: "soma dos saldos" },
          { label: "Recebimentos", value: String(data.payments.length), hint: "registrados no histórico" },
          { label: "Estudantes", value: String(data.students.length), hint: "com cadastro ativo" },
        ];
      case "school_admin":
        return [
          { label: "Famílias em captação", value: String(admissions.open), hint: admissions.enrolled + " matrícula(s) vinda(s) do funil" },
          { label: "Valor vencido", value: money(delinquency.totalOverdue), hint: delinquency.studentsInArrears + " família(s) em atraso" },
          { label: "Inadimplência", value: delinquencyRateLabel, hint: "do valor cobrado até hoje" },
          { label: "Matrículas em fluxo", value: String(pendingEnrollments), hint: "aguardando conclusão" },
        ];
      case "librarian":
        return [
          { label: "Obras no acervo", value: String(data.books.length), hint: "títulos cadastrados" },
          { label: "Disponíveis", value: String(data.books.filter((book) => book.status === "Disponível").length), hint: "prontas para empréstimo" },
          { label: "Emprestadas", value: String(data.books.filter((book) => book.status !== "Disponível").length), hint: "aguardando devolução" },
        ];
      case "operations":
        return [
          { label: "Itens de patrimônio", value: String(data.assets.length), hint: "recursos cadastrados" },
          { label: "Em uso", value: String(data.assets.filter((asset) => asset.status === "Em uso").length), hint: "funcionando normalmente" },
          { label: "Em manutenção", value: String(data.assets.filter((asset) => asset.status !== "Em uso").length), hint: "aguardando reparo" },
        ];
      case "coordinator":
        return [
          { label: "Turmas ativas", value: String(activeClasses.length), hint: "no ano letivo" },
          { label: "Frequência presente", value: `${attendanceRate}%`, hint: "registros de hoje" },
          { label: "Planos e projetos", value: String(data.plans.length), hint: "em acompanhamento" },
          { label: "Avaliações", value: String(data.assessments.length), hint: "cadastradas" },
        ];
      default:
        return [
          { label: "Estudantes", value: String(data.students.length), hint: "cadastros ativos" },
          { label: "Matrículas em fluxo", value: String(pendingEnrollments), hint: "aguardando conclusão" },
          { label: "Frequência presente", value: `${attendanceRate}%`, hint: "registros de hoje" },
          { label: "Lançamentos em aberto", value: String(openBills), hint: "cobranças com saldo" },
        ];
    }
  })();
  const guardianDescriptions: Partial<Record<Tab, string>> = {
    estudantes: "Dados do estudante vinculado à sua família.",
    frequencia: "Presenças, faltas e atrasos registrados pela escola.",
    atividades: "Atividades e prazos da turma do estudante.",
    boletim: "Médias e avaliações lançadas no período.",
    mensalidades: "Mensalidades, vencimentos e pagamentos registrados.",
    documentos: "Documentos entregues e pendências com a secretaria.",
    comunicacao: "Comunicados da escola e mensagens enviadas pela família.",
  };
  const describeTab = (item: Tab) => (guardianMode ? guardianDescriptions[item] : undefined) ?? tabInfo[item].description;

  const area = getPortalAreaByRole(role);
  const navItems: PortalNavItem[] = allowedTabs.map((item) => ({ id: item, label: tabInfo[item].label, icon: tabInfo[item].icon }));

  return (
    <PortalShell
      schoolSlug={SCHOOL_PROFILE.slug}
      area={area.slug}
      user={{ name: demoPersona[role], detail: area.name, initials: guardianMode ? "RC" : initialsFrom(area.name) }}
      nav={navItems}
      activeId={tab}
      onNavigate={(id) => { setTab(id as Tab); setSearch(""); }}
      title={tab === "inicio" ? area.name : tabInfo[tab].title}
      description={tab === "inicio" ? area.intro : describeTab(tab)}
      demo
      footer={<><span>{SCHOOL_PROFILE.name} · protótipo funcional</span>{notice && <span role="status">{notice}</span>}</>}
    >
          {guardianMode && <DemoViewerSelect students={data.students} label="Visualizando como responsável de" />}
          {tab === "inicio" && <>
            <section className={styles.stats} aria-label="Indicadores">
              {roleStats.map((stat) => <article key={stat.label}><span>{stat.label}</span><strong>{stat.value}</strong><small>{stat.hint}</small></article>)}
            </section>
            {(role === "finance" || role === "school_admin") && <SchoolHomeInsights role={role} bills={data.bills} leads={data.admissionLeads} today={today()} onOpen={(next) => setTab(next)} />}
            <section className={styles.panel}><div className={styles.panelHead}><div><h3>Acessos rápidos</h3><p>Escolha uma área para continuar.</p></div></div><div className={styles.quickGrid}>{allowedTabs.filter((x) => x !== "inicio").slice(0, 8).map((item) => <button key={item} type="button" onClick={() => setTab(item)}><span><Icon name={tabInfo[item].icon} size={20} /></span><span><strong>{tabInfo[item].label}</strong><small>{describeTab(item)}</small></span></button>)}</div></section>
            {guardianMode && <section className={styles.panel}><div className={styles.panelHead}><div><h3>Resumo de {viewerStudent?.name}</h3><p>Perfil de estudante exclusivamente fictício.</p></div></div><div className={styles.familySummary}><p><strong>Turma</strong> {viewerStudent?.className}</p><p><strong>Atividades</strong> {visibleTasks.filter((x) => !x.done).length} pendente(s)</p><p><strong>Frequência de hoje</strong> {todayAttendance[0]?.status ?? "Sem registro"}</p></div></section>}
          </>}
          {showTable && <section className={styles.panel}>
            <div className={styles.panelHead}><div><h3>{tabInfo[tab].title}</h3><p>{tabInfo[tab].description}</p></div>{tab !== "turmas" && <input aria-label="Pesquisar registros" className={styles.search} value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Pesquisar..." />}</div>
            {tab === "relatorios" ? <div className={styles.reportGrid}><article><strong>{data.students.length}</strong><span>Estudantes</span></article><article><strong>{pendingEnrollments}</strong><span>Matrículas em fluxo</span></article><article><strong>{attendanceRate}%</strong><span>Frequência</span></article><article><strong>{openBills}</strong><span>Em aberto (demo)</span></article><button type="button" className={styles.primaryButton} onClick={downloadReport}><Icon name="download" size={18} /> Exportar relatório CSV</button></div> :
              <div className={styles.tableWrap}><table><thead><tr>{tab === "estudantes" ? <><th>Estudante</th><th>Turma</th><th>Situação</th></> : tab === "equipe" ? <><th>Profissional</th><th>Atuação</th><th>Situação</th></> : tab === "matriculas" ? <><th>Estudante / candidato</th><th>Etapa</th><th>Turma</th><th>Documentos</th><th>Status</th><th>Vínculo</th><th>Ação</th></> : tab === "frequencia" ? <><th>Estudante</th><th>Turma</th><th>Data</th><th>Presença</th><th>Ação</th></> : tab === "financeiro" ? <><th>Estudante</th><th>Lançamento</th><th>Competência</th><th>Vencimento</th><th>Valor</th><th>Saldo</th><th>Status</th><th>Ação</th></> : tab === "biblioteca" ? <><th>Obra</th><th>Autor</th><th>Leitor</th><th>Situação</th><th>Ação</th></> : tab === "patrimonio" ? <><th>Item</th><th>Local</th><th>Estado</th><th>Ação</th></> : tab === "pedagogico" ? <><th>Plano / Projeto</th><th>Turma</th><th>Área</th><th>Status</th><th>Ação</th></> : tab === "atividades" ? <><th>Atividade</th><th>Turma</th><th>Prazo</th><th>Status</th></> : tab === "comunicacao" ? <><th>Comunicado</th><th>Mensagem</th><th>Público</th><th>Data</th></> : tab === "turmas" ? <><th>Turma</th><th>Etapa</th><th>Estudantes vinculados / capacidade</th><th>Ano</th><th>Turno</th><th>Sala</th><th>Status</th><th>Ação</th></> : <><th>Registro</th><th>Quantidade</th><th>Tipo</th></>}</tr></thead><tbody>{renderRecords()}</tbody></table></div>}
          </section>}
          {tab === "ficha" && !hydrated && <section className={styles.panel}><p className={styles.muted}>Carregando ficha do estudante…</p></section>}
          {tab === "ficha" && hydrated && <StudentProfileDemo
            students={profileStudents}
            selectedStudentId={selectedProfileStudent?.id ?? null}
            canEdit={role === "school_admin" || role === "secretary"}
            onSelectStudent={setProfileStudentId}
            onSave={(studentId, profile: SchoolStudentProfile) => {
              setData((current) => ({
                ...current,
                students: current.students.map((student) => student.id === studentId ? { ...student, profile } : student),
              }));
              setNotice("Ficha demonstrativa atualizada no cadastro local.");
            }}
          />}
          {((tab === "mensalidades" && guardianMode) || (tab === "financeiro" && (role === "finance" || role === "school_admin"))) && <SchoolPaymentCheckout mode={guardianMode ? "family" : "staff"} bills={visibleBills} allBills={data.bills} payments={guardianMode ? data.payments.filter((item) => item.studentId === viewerStudentId) : data.payments} onPatch={(patch) => setData((current) => ({ ...current, ...patch }))} />}
          {tab === "cobranca" && (role === "school_admin" || role === "finance") && <SchoolCollectionsPanel role={role} data={data} onPatch={(patch) => setData((current) => ({ ...current, ...patch }))} />}
          {tab === "eventos" && <SchoolEventsPanel role={role} data={data} viewerStudent={viewerStudent} onPatch={(patch) => setData((current) => ({ ...current, ...patch }))} />}
          {tab === "captacao" && (role === "school_admin" || role === "secretary") && <SchoolAdmissionsPanel role={role} data={data} onPatch={(patch) => setData((current) => ({ ...current, ...patch }))} />}
          {tab === "frequencia" && <SchoolAttendancePanel role={role} data={data} onPatch={(patch) => setData((current) => ({ ...current, ...patch }))} />}
          {["mensalidades", "disciplinas", "avaliacoes", "boletim"].includes(tab) && <SchoolAcademicFinancePanel
            module={tab as "mensalidades" | "disciplinas" | "avaliacoes" | "boletim"}
            role={role}
            data={data}
            onPatch={(patch) => setData((current) => ({ ...current, ...patch }))}
          />}
          {tab === "turmas" && role === "school_admin" && <section className={styles.panel}>
            <div className={styles.panelHead}><div><h3>Cadastrar turma</h3><p>Uma turma criada aqui passa a ser a referência usada por cadastros e avaliações.</p></div></div>
            <form className={styles.form} onSubmit={createSchoolClass}>
              <label>Nome da turma<input value={classNameDraft} onChange={(event) => setClassNameDraft(event.target.value)} maxLength={120} placeholder="Ex.: G2 · Turma A ou 6º ano · Turma B" required /></label>
              <label>Etapa de ensino<select value={classStage} onChange={(event) => setClassStage(event.target.value)}>
                <option>Educação Infantil · G2</option><option>Educação Infantil · G3</option><option>Educação Infantil · G4</option><option>Educação Infantil · G5</option>
                <option>Ensino Fundamental · Anos iniciais</option><option>Ensino Fundamental · Anos finais</option>
              </select></label>
              <label>Ano letivo<input type="number" min="2000" max="2100" value={classYear} onChange={(event) => setClassYear(event.target.value)} required /></label>
              <label>Turno<select value={classShift} onChange={(event) => setClassShift(event.target.value)}><option>A definir</option><option>Matutino</option><option>Vespertino</option><option>Integral</option></select></label>
              <label>Sala<input value={classRoom} onChange={(event) => setClassRoom(event.target.value)} maxLength={80} /></label>
              <label>Capacidade máxima (opcional)<input type="number" min="1" max="100" value={classCapacity} onChange={(event) => setClassCapacity(event.target.value)} /></label>
              <button className={styles.primaryButton} type="submit">Cadastrar turma</button>
            </form>
          </section>}
          {showForm && <section className={styles.panel}><div className={styles.panelHead}><div><h3>{tab === "matriculas" ? "Registrar pré-matrícula" : tab === "financeiro" ? "Adicionar lançamento demonstrativo" : tab === "biblioteca" ? "Adicionar obra ao acervo demonstrativo" : tab === "estudantes" ? "Adicionar estudante demonstrativo" : tab === "equipe" ? "Adicionar profissional demonstrativo" : tab === "pedagogico" ? "Criar plano ou projeto" : tab === "comunicacao" ? "Publicar comunicado" : "Cadastrar item de patrimônio"}</h3><p>Os registros criados não são enviados à escola nem armazenados em servidor.</p></div></div>
            <form className={styles.form} onSubmit={submit}><label>{tab === "matriculas" ? "Nome fictício do solicitante" : tab === "comunicacao" ? (guardianMode ? "Assunto da mensagem" : "Título do comunicado") : tab === "biblioteca" ? "Título da obra" : tab === "financeiro" ? "Estudante (nome fictício)" : tab === "pedagogico" ? "Nome do plano ou projeto" : "Nome / identificação"}<input value={draftName} onChange={(e) => setDraftName(e.target.value)} required maxLength={120} placeholder="Digite para testar" /></label><label>{tab === "matriculas" ? "Etapa de ensino" : tab === "comunicacao" ? "Mensagem" : tab === "biblioteca" ? "Autor / responsável pelo acervo" : tab === "financeiro" ? "Descrição do lançamento" : tab === "pedagogico" ? "Área / componente" : tab === "equipe" ? "Função" : "Detalhes"}{tab === "equipe" ? <select value={draftDetail} onChange={(e) => setDraftDetail(e.target.value)} required><option value="">Selecione a função</option><option>Docente</option><option>Coordenação pedagógica</option><option>Secretaria escolar</option><option>Financeiro</option><option>Biblioteca</option><option>Operações e infraestrutura</option></select> : tab === "comunicacao" ? <textarea value={draftDetail} onChange={(e) => setDraftDetail(e.target.value)} maxLength={2000} placeholder="Escreva o comunicado para as famílias" required /> : <input value={draftDetail} onChange={(e) => setDraftDetail(e.target.value)} maxLength={240} placeholder="Informação demonstrativa" />}</label>{tab === "financeiro" && <label>Valor do lançamento (R$)<input type="number" min="0.01" step="0.01" value={draftAmount} onChange={(e) => setDraftAmount(e.target.value)} required /></label>}{tab === "equipe" && ["Docente", "Coordenação pedagógica"].includes(draftDetail) && <label>Turmas atribuídas<select multiple value={draftAssignedClassIds.map(String)} onChange={(event) => setDraftAssignedClassIds(Array.from(event.currentTarget.selectedOptions, (option) => Number(option.value)))}>{activeClasses.map((schoolClass) => <option key={schoolClass.id} value={schoolClass.id}>{schoolClass.name} · {schoolClass.year}</option>)}</select><small>Use Ctrl (Windows) ou Command (Mac) para selecionar mais de uma turma.</small></label>}{["matriculas", "estudantes", "pedagogico", "comunicacao"].includes(tab) && <label>{tab === "comunicacao" ? "Público" : "Turma / destino"}<select value={draftClass} onChange={(e) => setDraftClass(e.target.value)}>{(tab === "comunicacao" ? [...activeClasses.map((item) => item.name), "Todas as turmas"] : activeClasses.map((item) => item.name)).map((name) => <option key={name}>{name}</option>)}{tab === "matriculas" && <option>A definir</option>}</select></label>}{tab === "comunicacao" && <><label>Categoria<select value={draftNoticeCategory} onChange={(event) => setDraftNoticeCategory(event.target.value)}><option>Geral</option><option>Pedagógico</option><option>Reunião</option><option>Evento</option><option>Financeiro</option><option>Urgente</option></select></label><label className={styles.checkField}><input type="checkbox" checked={draftNoticeRequiresAcknowledgement} onChange={(event) => setDraftNoticeRequiresAcknowledgement(event.target.checked)} /> Exigir confirmação de ciência da família</label></>}<button className={styles.primaryButton} type="submit">{tab === "comunicacao" ? "Publicar comunicado demonstrativo" : "Adicionar à demonstração"}</button></form>
          </section>}
          {tab === "comunicacao" && <>
            <section className={styles.panel}>
              <div className={styles.panelHead}><div><h3>{guardianMode ? "Comunicados da escola" : "Comunicados publicados"}</h3><p>{guardianMode ? "Avisos da turma e comunicados gerais." : "Publicações locais e confirmações de ciência."}</p></div><StatusPill status="Demonstração local" /></div>
              <div className={styles.messageList}>
                {communicationNotices.map((item) => <article key={item.id}>
                  <strong>{item.title}</strong><span>{item.category ?? "Geral"} · {item.audience} · {formatDateBR(item.date)}</span><p>{item.body}</p>
                  {item.requiresAcknowledgement && guardianMode && (isSchoolNoticeAcknowledged(item, viewerStudentId) ? <p className={styles.liveNotice}>Ciência registrada.</p> : <button type="button" className={styles.smallButton} onClick={() => acknowledgeNotice(item.id)}>Marcar como ciente</button>)}
                  {item.requiresAcknowledgement && !guardianMode && <span>{item.acknowledgements?.length ?? 0} confirmação(ões) de ciência</span>}
                </article>)}
                {communicationNotices.length === 0 && <p className={styles.empty}>Nenhum comunicado para este público.</p>}
              </div>
              <p className={styles.muted}>Nenhuma mensagem é enviada para fora do navegador.</p>
            </section>
            <section className={styles.panel}>
              <div className={styles.panelHead}><div><h3>{guardianMode ? "Mensagens enviadas à escola" : "Solicitações das famílias"}</h3><p>Acompanhamento e histórico de solicitações demonstrativas.</p></div></div>
              <div className={styles.messageList}>
                {communicationMessages.map((item) => <article key={item.id}>
                  <strong>{item.subject}</strong><span>{item.sender} · {item.date} · {item.status}</span><p>{item.message}</p>
                  {item.response && <div className={styles.messageReply}><strong>Resposta da escola</strong><p>{item.response}</p>{item.answeredAt && <span>Respondida em {new Date(item.answeredAt).toLocaleString("pt-BR")}</span>}</div>}
                  {!guardianMode && item.status !== "Respondida" && <button type="button" className={styles.smallButton} onClick={() => { setReplyingMessageId(item.id); setReplyDraft(""); }}>Responder</button>}
                  {!guardianMode && replyingMessageId === item.id && <form className={styles.messageReplyForm} onSubmit={(event) => submitMessageReply(event, item.id)}><label>Resposta para a família<textarea value={replyDraft} onChange={(event) => setReplyDraft(event.target.value)} maxLength={1000} required placeholder="Escreva uma resposta demonstrativa..." /></label><div className={styles.replyActions}><button className={styles.primaryButton} type="submit">Registrar resposta</button><button className={styles.secondaryButton} type="button" onClick={() => { setReplyingMessageId(null); setReplyDraft(""); }}>Cancelar</button></div></form>}
                </article>)}
                {communicationMessages.length === 0 && <p className={styles.empty}>Nenhuma solicitação registrada.</p>}
              </div>
            </section>
            {guardianMode && <section className={styles.panel}><h3>Enviar mensagem à escola</h3><p className={styles.muted}>Solicitação demonstrativa para a Secretaria.</p><form className={styles.form} onSubmit={submit}><label>Assunto<input value={draftName} onChange={(event) => setDraftName(event.target.value)} maxLength={120} required /></label><label>Mensagem<textarea value={draftDetail} onChange={(event) => setDraftDetail(event.target.value)} maxLength={1000} required /></label><button className={styles.primaryButton} type="submit">Enviar solicitação demonstrativa</button></form></section>}
          </>}
          {tab === "documentos" && hydrated && <SchoolDocumentChecklistDemo role={role} documents={data.demoDocumentChecklist} students={data.students} auditEvents={data.auditEvents} actionPending={documentActionPending} onAction={(documentId, action, reasonCode) => void changeDemoDocument(documentId, action, reasonCode)} />}
    </PortalShell>
  );
}
