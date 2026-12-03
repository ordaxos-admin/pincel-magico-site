"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import styles from "./school-operations-demo.module.css";
import SchoolAcademicFinancePanel from "./school-academic-finance-panel";
import SchoolAttendancePanel from "./school-attendance-panel";
import { assignStudentToClass, confirmSchoolEnrollment, createSchoolClass as createSchoolClassRecord, setSchoolClassStatus } from "@/lib/school-registry.mjs";
import type { SchoolRole, SchoolOperationsData, SchoolDemoData, SchoolTask, SchoolNotice } from "@/lib/school-domain";
import { calculateChargeBalance, calculateReportCard, generateMonthlyCharges, registerPayment, upsertGrade } from "@/lib/school-academic-finance.mjs";
import { initialOperationsData, initialSchoolData } from "@/lib/school-demo-defaults.mjs";
import { SCHOOL_DEMO_STORAGE_KEY, ensureSchoolDemoStore, parseSchoolDemoStore, writeSchoolDemoSection } from "@/lib/school-demo-store.mjs";

type Role = Exclude<SchoolRole, "teacher" | "student">;
type Tab = "inicio" | "matriculas" | "estudantes" | "equipe" | "turmas" | "frequencia" | "disciplinas" | "pedagogico" | "atividades" | "avaliacoes" | "boletim" | "financeiro" | "mensalidades" | "biblioteca" | "patrimonio" | "comunicacao" | "documentos" | "relatorios";
type DemoData = SchoolOperationsData;

const today = () => new Date().toLocaleDateString("en-CA");
const dateLabel = () => new Intl.DateTimeFormat("pt-BR").format(new Date());
const initialData = initialOperationsData as DemoData;

const tabInfo: Record<Tab, { label: string; title: string; description: string }> = {
  inicio: { label: "Visão geral", title: "Painel da escola", description: "Acompanhe os principais fluxos escolares em um só lugar." },
  matriculas: { label: "Matrículas", title: "Matrículas e inscrições", description: "Organize pré-matrículas, análise, documentos e confirmação de vagas." },
  estudantes: { label: "Estudantes", title: "Cadastro de estudantes", description: "Consulte a base demonstrativa e organize vínculos com turmas." },
  equipe: { label: "Equipe", title: "Equipe escolar", description: "Visualize profissionais e suas áreas de atuação." },
  turmas: { label: "Turmas", title: "Turmas e organização", description: "Consulte agrupamentos, etapas e capacidade pedagógica." },
  frequencia: { label: "Frequência", title: "Frequência escolar", description: "Registre presenças e acompanhe ausências por turma." },
  disciplinas: { label: "Disciplinas", title: "Matriz curricular", description: "Cadastre componentes curriculares, etapas e carga horária semanal." },
  pedagogico: { label: "Pedagógico", title: "Coordenação pedagógica", description: "Acompanhe planos de ensino, projetos e pontos de atenção." },
  atividades: { label: "Atividades", title: "Atividades e calendário", description: "Consulte entregas e atividades distribuídas às turmas." },
  financeiro: { label: "Contas a receber", title: "Contas a receber", description: "Acompanhe cobranças avulsas, vencimentos e saldos em aberto." },
  mensalidades: { label: "Mensalidades", title: "Planos e mensalidades", description: "Gerencie planos recorrentes, gere cobranças por competência e registre recebimentos demonstrativos." },
  avaliacoes: { label: "Avaliações e notas", title: "Avaliações e lançamento de notas", description: "Organize instrumentos avaliativos por turma, disciplina e período e registre notas de 0 a 10." },
  boletim: { label: "Boletim", title: "Boletim escolar", description: "Consulte médias ponderadas por disciplina, avaliações lançadas e pendências do período." },
  biblioteca: { label: "Biblioteca", title: "Biblioteca e empréstimos", description: "Controle acervo, disponibilidade e devoluções." },
  patrimonio: { label: "Patrimônio", title: "Estrutura e patrimônio", description: "Acompanhe recursos, ambientes e manutenção." },
  comunicacao: { label: "Comunicação", title: "Comunicação com famílias", description: "Publique comunicados e acompanhe solicitações recebidas." },
  documentos: { label: "Documentos", title: "Documentação escolar", description: "Acompanhe checklists e pendências documentais." },
  relatorios: { label: "Relatórios", title: "Relatórios e indicadores", description: "Consulte indicadores e exporte relatórios demonstrativos." },
};

const tabsByRole: Record<Role, Tab[]> = {
  school_admin: ["inicio", "matriculas", "estudantes", "equipe", "turmas", "frequencia", "disciplinas", "pedagogico", "atividades", "avaliacoes", "boletim", "financeiro", "mensalidades", "biblioteca", "patrimonio", "comunicacao", "documentos", "relatorios"],
  secretary: ["inicio", "matriculas", "estudantes", "equipe", "turmas", "frequencia", "disciplinas", "boletim", "documentos", "comunicacao", "relatorios"],
  coordinator: ["inicio", "turmas", "frequencia", "disciplinas", "pedagogico", "atividades", "avaliacoes", "boletim", "comunicacao", "relatorios"],
  guardian: ["inicio", "estudantes", "frequencia", "atividades", "boletim", "mensalidades", "documentos", "comunicacao"],
  finance: ["inicio", "financeiro", "mensalidades", "relatorios"],
  librarian: ["inicio", "biblioteca"],
  operations: ["inicio", "patrimonio"],
};
const roleInfo: Record<Role, { name: string; eyebrow: string; intro: string }> = {
  school_admin: { name: "Direção e Gestão", eyebrow: "ADMINISTRAÇÃO ESCOLAR", intro: "Indicadores, pessoas, estrutura e decisões administrativas." },
  secretary: { name: "Secretaria Escolar", eyebrow: "ATENDIMENTO E REGISTROS", intro: "Matrículas, cadastros, documentos e atendimento às famílias." },
  coordinator: { name: "Coordenação Pedagógica", eyebrow: "GESTÃO PEDAGÓGICA", intro: "Turmas, frequência, planos de ensino e acompanhamento pedagógico." },
  guardian: { name: "Área da Família", eyebrow: "ESPAÇO DO RESPONSÁVEL", intro: "Informações do estudante, rotina escolar e comunicação com a escola." },
  finance: { name: "Financeiro Escolar", eyebrow: "GESTÃO FINANCEIRA", intro: "Acompanhamento de lançamentos, recebimentos e relatórios financeiros demonstrativos." },
  librarian: { name: "Biblioteca Escolar", eyebrow: "ACERVO E LEITURA", intro: "Acervo, disponibilidade, empréstimos e devoluções demonstrativas." },
  operations: { name: "Operações e Infraestrutura", eyebrow: "PATRIMÔNIO E AMBIENTES", intro: "Recursos, equipamentos, ambientes e manutenção preventiva." },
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
  const guardianMode = role === "guardian";
  const editable = !guardianMode;
  const allowedTabs = tabsByRole[role];

  useEffect(() => {
        const defaults = { school: initialSchoolData, operations: initialData };
    const snapshot = ensureSchoolDemoStore(localStorage, defaults) as { school: SchoolDemoData; operations: DemoData };
    const attendance = snapshot.operations.attendance.map((item) => ({ ...item, date: item.date || today() }));
    const messages = snapshot.operations.messages.map((item) => ({ ...item, date: item.date || dateLabel() }));
    setData({ ...snapshot.operations, attendance, messages } as DemoData);
    setSharedTasks(snapshot.school.tasks as SchoolTask[]);
    setSharedNotices(snapshot.school.notices as SchoolNotice[]);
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
        setData(snapshot.operations as DemoData);
        setSharedTasks(snapshot.school.tasks as SchoolTask[]);
        setSharedNotices(snapshot.school.notices as SchoolNotice[]);
      } catch { setNotice("Não foi possível sincronizar os dados demonstrativos."); }
    };
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, []);

  const visibleStudents = useMemo(
    () => guardianMode ? data.students.filter((student) => student.id === 1) : data.students,
    [data.students, guardianMode],
  );
  const visibleAttendance = guardianMode ? data.attendance.filter((item) => item.studentId === 1 || (!Number.isSafeInteger(item.studentId) && item.student === "Clara Matos")) : data.attendance;
  const todayAttendance = visibleAttendance.filter((item) => item.date === today());
  const visibleTasks = guardianMode ? sharedTasks.filter((item) => item.className === "3º ano · Turma A") : sharedTasks;
  const visibleBills = guardianMode ? data.bills.filter((item) => item.studentId === 1 || (!Number.isSafeInteger(item.studentId) && item.student === "Clara Matos")) : data.bills;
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

  function update<K extends keyof DemoData>(key: K, id: number, patch: Partial<DemoData[K][number]>) {
    setData((current) => ({ ...current, [key]: current[key].map((item) => item.id === id ? { ...item, ...patch } : item) }));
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
      setNotice("Todos os documentos desta matrícula já foram recebidos; aguarde a conferência.");
      return;
    }
    const nextReceived = Math.min(required, received + 1);
    update("enrollments", enrollment.id, {
      documentsRequired: required,
      documentsReceived: nextReceived,
      documents: nextReceived + " de " + required,
      status: nextReceived >= required ? "Aguardando conferência" : "Aguardando documentos",
    });
    setNotice("Recebimento de documento registrado na matrícula.");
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
      setData((current) => ({ ...current, messages: [...current.messages, { id, sender: "Responsável de demonstração", subject: name, message: draftDetail, status: "Recebida", date }] }));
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
    } else if (tab === "comunicacao") {
      setSharedNotices((current) => [...current, { id, title: name, body: draftDetail, audience: draftClass, date }]);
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
    if (tab === "estudantes") return visibleStudents.filter((x) => `${x.name} ${x.className}`.toLocaleLowerCase("pt-BR").includes(term)).map((x) => <tr key={x.id}><td>{x.name}</td><td>{x.className}</td><td><span className={styles.pill}>{x.status}</span></td></tr>);
    if (tab === "equipe") return data.staff.filter((x) => `${x.name} ${x.role}`.toLowerCase().includes(term)).map((x) => <tr key={x.id}><td>{x.name}</td><td>{x.role}</td><td><span className={styles.pill}>{x.status}</span></td></tr>);
    if (tab === "matriculas") return data.enrollments.filter((x) => `${x.name} ${x.stage} ${x.status}`.toLowerCase().includes(term)).map((x) => <tr key={x.id}><td>{x.name}</td><td>{x.stage}</td><td>{x.status === "Matrícula confirmada" ? x.className : <select aria-label={"Turma da matrícula de " + x.name} value={x.classId ?? ""} onChange={(event) => { const selectedClass = activeClasses.find((item) => item.id === Number(event.target.value)); if (selectedClass) update("enrollments", x.id, { classId: selectedClass.id, className: selectedClass.name }); }}><option value="">A definir</option>{activeClasses.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select>}</td><td>{x.documents}</td><td><span className={styles.pill}>{x.status}</span></td><td>{x.studentId ? `Estudante #${x.studentId}` : "Aguardando vínculo"}</td><td>{editable && x.status !== "Matrícula confirmada" && <button className={styles.smallButton} onClick={() => advanceEnrollment(x)}>{x.status === "Aguardando conferência" ? "Efetivar matrícula" : "Avançar etapa"}</button>}</td></tr>);
    if (tab === "frequencia") return visibleAttendance.filter((x) => `${x.student} ${x.className}`.toLowerCase().includes(term)).map((x) => <tr key={x.id}><td>{x.student}</td><td>{x.className}</td><td>{x.date}</td><td><span className={styles.pill}>{x.status}</span></td><td>{editable && <button className={styles.smallButton} onClick={() => update("attendance", x.id, { status: x.status === "Presente" ? "Falta" : "Presente" })}>Alternar presença</button>}</td></tr>);
    if (tab === "financeiro" || tab === "mensalidades") return visibleBills
      .filter((x) => tab !== "mensalidades" || x.category === "Mensalidade" || x.competence)
      .filter((x) => `${x.student} ${x.reference} ${x.competence ?? ""}`.toLowerCase().includes(term))
      .map((x) => <tr key={x.id}>
        <td>{x.student}</td><td>{x.reference}</td><td>{x.competence ?? "Avulso"}</td>
        <td>{x.due}</td><td>{x.amount.toLocaleString("pt-BR", { style: "currency", currency: "BRL" })}</td>
        <td>{calculateChargeBalance(x).toLocaleString("pt-BR", { style: "currency", currency: "BRL" })}</td>
        <td><span className={styles.pill}>{x.status}</span></td>
        <td>{canManageFinance && calculateChargeBalance(x) > 0 && <button className={styles.smallButton} onClick={() => {
          const payment = registerPayment(data.bills, data.payments, { id: Date.now(), chargeId: x.id, amount: calculateChargeBalance(x), paidAt: today(), method: "Recebimento integral demonstrativo" });
          setData((current) => ({ ...current, bills: payment.bills, payments: payment.payments }));
          setNotice("Recebimento demonstrativo registrado no histórico.");
        }}>Receber saldo</button>}</td>
      </tr>);
    if (tab === "biblioteca") return data.books.filter((x) => `${x.title} ${x.author}`.toLowerCase().includes(term)).map((x) => <tr key={x.id}><td>{x.title}</td><td>{x.author}</td><td>{x.borrower}</td><td><span className={styles.pill}>{x.status}</span></td><td>{(role === "school_admin" || role === "librarian") && <button className={styles.smallButton} onClick={() => update("books", x.id, { status: x.status === "Disponível" ? "Emprestado" : "Disponível", borrower: x.status === "Disponível" ? "Leitor de demonstração" : "—" })}>{x.status === "Disponível" ? "Emprestar" : "Registrar devolução"}</button>}</td></tr>);
    if (tab === "patrimonio") return data.assets.filter((x) => `${x.name} ${x.location}`.toLowerCase().includes(term)).map((x) => <tr key={x.id}><td>{x.name}</td><td>{x.location}</td><td><span className={styles.pill}>{x.status}</span></td><td>{(role === "school_admin" || role === "operations") && <button className={styles.smallButton} onClick={() => update("assets", x.id, { status: x.status === "Em uso" ? "Em manutenção" : "Em uso" })}>Atualizar estado</button>}</td></tr>);
    if (tab === "pedagogico") return data.plans.filter((x) => `${x.title} ${x.className}`.toLowerCase().includes(term)).map((x) => <tr key={x.id}><td>{x.title}</td><td>{x.className}</td><td>{x.area}</td><td><span className={styles.pill}>{x.status}</span></td><td>{role === "coordinator" && <button className={styles.smallButton} onClick={() => update("plans", x.id, { status: x.status === "Planejado" ? "Em andamento" : "Concluído" })}>Avançar plano</button>}</td></tr>);
    if (tab === "avaliacoes") return data.assessments.filter((x) => `${x.title} ${data.subjects.find((s) => s.id === x.subjectId)?.name ?? ""} ${x.className}`.toLowerCase().includes(term)).map((x) => <tr key={x.id}>
      <td>{x.title}</td><td>{data.subjects.find((s) => s.id === x.subjectId)?.name ?? "Disciplina indisponível"}</td><td>{x.className}</td>
      <td>{x.date}</td><td>{data.academicTerms.find((t) => t.id === x.termId)?.label ?? "Período não localizado"}</td><td><span className={styles.pill}>{x.status}</span></td>
      <td><button className={styles.smallButton} onClick={() => { setGradeAssessmentId(String(x.id)); setTab("avaliacoes"); }}>Selecionar para lançar notas</button></td>
    </tr>);
    if (tab === "boletim") return reportCard.subjects.map((x) => <tr key={x.subjectId}>
      <td>{x.subject}</td><td>{x.completedAssessments}</td><td>{x.pendingAssessments}</td>
      <td>{x.average === null ? "Aguardando lançamento" : x.average.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
    </tr>);
    if (tab === "atividades") return visibleTasks.filter((x) => x.title.toLocaleLowerCase("pt-BR").includes(term)).map((x) => <tr key={x.id}><td>{x.title}</td><td>{x.className}</td><td>{x.due}</td><td><span className={styles.pill}>{x.done ? "Concluída" : "Pendente"}</span></td></tr>);
    if (tab === "comunicacao") return sharedNotices.filter((x) => `${x.title} ${x.body}`.toLowerCase().includes(term)).map((x) => <tr key={x.id}><td>{x.title}</td><td>{x.body}</td><td>{x.audience}</td><td>{x.date}</td></tr>);
    if (tab === "documentos") return (guardianMode ? [{ id: 0, name: "Clara Matos", stage: "Ensino Fundamental", className: "3º ano · Turma A", documents: "2 de 4", documentsRequired: 4, documentsReceived: 2, status: "Documentos demonstrativos" }] : data.enrollments).map((x) => <tr key={x.id}><td>{x.name}</td><td>{x.stage}</td><td>{x.documents}</td><td><span className={styles.pill}>{x.status}</span></td><td>{(role === "school_admin" || role === "secretary") && x.status !== "Matrícula confirmada" && <button className={styles.smallButton} onClick={() => registerEnrollmentDocument(x)}>Registrar recebimento</button>}</td></tr>);
    if (tab === "turmas") return data.classes
      .filter((item) => `${item.name} ${item.stage} ${item.year} ${item.shift}`.toLocaleLowerCase("pt-BR").includes(term))
      .map((schoolClass) => {
        const count = data.students.filter((student) => student.classId === schoolClass.id || (!student.classId && student.className === schoolClass.name)).length;
        return <tr key={schoolClass.id}>
          <td>{schoolClass.name}</td><td>{schoolClass.stage}</td>
          <td>{count}{schoolClass.capacity ? ` / ${schoolClass.capacity}` : ""}</td>
          <td>{schoolClass.year}</td><td>{schoolClass.shift}</td><td>{schoolClass.room}</td>
          <td><span className={styles.pill}>{schoolClass.status}</span></td>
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
  const showTable = !["inicio", "relatorios", "mensalidades", "disciplinas", "avaliacoes", "boletim", "frequencia"].includes(tab);

  return (
    <div className={styles.shell}>
      <aside className={styles.sidebar}>
        <a className={styles.brand} href="/pincelmagico"><span className={styles.brandMark}>PM</span><span>Centro Educacional<strong>Pincel Mágico</strong></span></a>
        <div className={styles.roleTag}>{roleInfo[role].eyebrow}</div>
        <nav className={styles.nav} aria-label="Navegação do portal">
          {allowedTabs.map((item) => <button key={item} className={tab === item ? styles.navActive : styles.navItem} onClick={() => { setTab(item); setSearch(""); }}>{tabInfo[item].label}</button>)}
        </nav>
        <div className={styles.sidebarFoot}>Área demonstrativa<br /><a href="/pincelmagico">Voltar ao site da escola</a></div>
      </aside>
      <main className={styles.main}>
        <header className={styles.header}><div><span>{roleInfo[role].eyebrow}</span><h1>{roleInfo[role].name}</h1></div><div className={styles.headerRight}><span className={styles.demoBadge}>DEMONSTRAÇÃO</span><span className={styles.avatar}>PM</span></div></header>
        <div className={styles.content}>
          <div className={styles.welcome}><div><p className={styles.kicker}>CENTRO EDUCACIONAL PINCEL MÁGICO</p><h2>{tabInfo[tab].title}</h2><p>{tab === "inicio" ? roleInfo[role].intro : tabInfo[tab].description}</p></div><div className={styles.today}>Hoje<br /><strong>{dateLabel()}</strong></div></div>
          <div className={styles.demoNotice}><strong>Ambiente de demonstração.</strong> Todos os registros são fictícios e ficam somente neste navegador. Não informe dados reais de crianças, responsáveis ou profissionais.</div>
          {tab === "inicio" && <>
            <section className={styles.stats} aria-label="Indicadores da escola">
              <article><span>Estudantes</span><strong>{guardianMode ? visibleStudents.length : data.students.length}</strong><small>cadastros fictícios</small></article>
              <article><span>Matrículas em fluxo</span><strong>{pendingEnrollments}</strong><small>processos demonstrativos</small></article>
              <article><span>Frequência presente</span><strong>{attendanceRate}%</strong><small>amostra do dia</small></article>
              <article><span>Lançamentos em aberto</span><strong>{guardianMode ? visibleBills.filter((x) => x.status === "Em aberto").length : openBills}</strong><small>sem cobrança real</small></article>
            </section>
            <section className={styles.panel}><div className={styles.panelHead}><div><h3>Acessos rápidos</h3><p>Escolha uma área para continuar.</p></div></div><div className={styles.quickGrid}>{allowedTabs.filter((x) => x !== "inicio").slice(0, 8).map((item) => <button key={item} onClick={() => setTab(item)}><strong>{tabInfo[item].label}</strong><span>{tabInfo[item].description}</span></button>)}</div></section>
            {guardianMode && <section className={styles.panel}><div className={styles.panelHead}><div><h3>Resumo de Clara Matos</h3><p>Perfil de estudante exclusivamente fictício.</p></div></div><div className={styles.familySummary}><p><strong>Turma:</strong> 3º ano · Turma A</p><p><strong>Atividades:</strong> {visibleTasks.filter((x) => !x.done).length} pendente(s)</p><p><strong>Frequência de hoje:</strong> {todayAttendance[0]?.status ?? "Sem registro"}</p></div></section>}
          </>}
          {showTable && <section className={styles.panel}>
            <div className={styles.panelHead}><div><h3>{tabInfo[tab].title}</h3><p>{tabInfo[tab].description}</p></div>{tab !== "turmas" && <input aria-label="Pesquisar registros" className={styles.search} value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Pesquisar..." />}</div>
            {tab === "relatorios" ? <div className={styles.reportGrid}><article><strong>{data.students.length}</strong><span>Estudantes</span></article><article><strong>{pendingEnrollments}</strong><span>Matrículas em fluxo</span></article><article><strong>{attendanceRate}%</strong><span>Frequência</span></article><article><strong>{openBills}</strong><span>Em aberto (demo)</span></article><button className={styles.primaryButton} onClick={downloadReport}>Exportar relatório CSV</button></div> :
              <div className={styles.tableWrap}><table><thead><tr>{tab === "estudantes" ? <><th>Estudante</th><th>Turma</th><th>Situação</th></> : tab === "equipe" ? <><th>Profissional</th><th>Atuação</th><th>Situação</th></> : tab === "matriculas" ? <><th>Estudante / candidato</th><th>Etapa</th><th>Turma</th><th>Documentos</th><th>Status</th><th>Vínculo</th><th>Ação</th></> : tab === "frequencia" ? <><th>Estudante</th><th>Turma</th><th>Data</th><th>Presença</th><th>Ação</th></> : tab === "financeiro" ? <><th>Estudante</th><th>Lançamento</th><th>Competência</th><th>Vencimento</th><th>Valor</th><th>Saldo</th><th>Status</th><th>Ação</th></> : tab === "biblioteca" ? <><th>Obra</th><th>Autor</th><th>Leitor</th><th>Situação</th><th>Ação</th></> : tab === "patrimonio" ? <><th>Item</th><th>Local</th><th>Estado</th><th>Ação</th></> : tab === "pedagogico" ? <><th>Plano / Projeto</th><th>Turma</th><th>Área</th><th>Status</th><th>Ação</th></> : tab === "atividades" ? <><th>Atividade</th><th>Turma</th><th>Prazo</th><th>Status</th></> : tab === "comunicacao" ? <><th>Comunicado</th><th>Mensagem</th><th>Público</th><th>Data</th></> : tab === "documentos" ? <><th>Solicitante</th><th>Etapa</th><th>Checklist</th><th>Status</th><th>Ação</th></> : tab === "turmas" ? <><th>Turma</th><th>Etapa</th><th>Estudantes vinculados / capacidade</th><th>Ano</th><th>Turno</th><th>Sala</th><th>Status</th><th>Ação</th></> : <><th>Registro</th><th>Quantidade</th><th>Tipo</th></>}</tr></thead><tbody>{renderRecords()}</tbody></table></div>}
          </section>}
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
            <form className={styles.form} onSubmit={submit}><label>{tab === "matriculas" ? "Nome fictício do solicitante" : tab === "comunicacao" ? (guardianMode ? "Assunto da mensagem" : "Título do comunicado") : tab === "biblioteca" ? "Título da obra" : tab === "financeiro" ? "Estudante (nome fictício)" : tab === "pedagogico" ? "Nome do plano ou projeto" : "Nome / identificação"}<input value={draftName} onChange={(e) => setDraftName(e.target.value)} required maxLength={120} placeholder="Digite para testar" /></label><label>{tab === "matriculas" ? "Etapa de ensino" : tab === "comunicacao" ? "Mensagem" : tab === "biblioteca" ? "Autor / responsável pelo acervo" : tab === "financeiro" ? "Descrição do lançamento" : tab === "pedagogico" ? "Área / componente" : tab === "equipe" ? "Função" : "Detalhes"}{tab === "equipe" ? <select value={draftDetail} onChange={(e) => setDraftDetail(e.target.value)} required><option value="">Selecione a função</option><option>Docente</option><option>Coordenação pedagógica</option><option>Secretaria escolar</option><option>Financeiro</option><option>Biblioteca</option><option>Operações e infraestrutura</option></select> : <input value={draftDetail} onChange={(e) => setDraftDetail(e.target.value)} maxLength={240} placeholder="Informação demonstrativa" />}</label>{tab === "financeiro" && <label>Valor do lançamento (R$)<input type="number" min="0.01" step="0.01" value={draftAmount} onChange={(e) => setDraftAmount(e.target.value)} required /></label>}{tab === "equipe" && ["Docente", "Coordenação pedagógica"].includes(draftDetail) && <label>Turmas atribuídas<select multiple value={draftAssignedClassIds.map(String)} onChange={(event) => setDraftAssignedClassIds(Array.from(event.currentTarget.selectedOptions, (option) => Number(option.value)))}>{activeClasses.map((schoolClass) => <option key={schoolClass.id} value={schoolClass.id}>{schoolClass.name} · {schoolClass.year}</option>)}</select><small>Use Ctrl (Windows) ou Command (Mac) para selecionar mais de uma turma.</small></label>}{["matriculas", "estudantes", "pedagogico", "comunicacao"].includes(tab) && <label>{tab === "comunicacao" ? "Público" : "Turma / destino"}<select value={draftClass} onChange={(e) => setDraftClass(e.target.value)}>{(tab === "comunicacao" ? [...activeClasses.map((item) => item.name), "Todas as turmas"] : activeClasses.map((item) => item.name)).map((name) => <option key={name}>{name}</option>)}{tab === "matriculas" && <option>A definir</option>}</select></label>}<button className={styles.primaryButton} type="submit">Adicionar à demonstração</button></form>
          </section>}
          {tab === "comunicacao" && <section className={styles.panel}><div className={styles.panelHead}><div><h3>Solicitações recebidas</h3><p>Mensagens fictícias enviadas pela área da família.</p></div></div><div className={styles.messageList}>{data.messages.filter((item) => !guardianMode || item.sender === "Responsável de demonstração").map((item) => <article key={item.id}><strong>{item.subject}</strong><span>{item.sender} · {item.date} · {item.status}</span><p>{item.message}</p></article>)}</div></section>}
          {guardianMode && tab === "comunicacao" && <section className={styles.panel}><h3>Enviar mensagem à escola</h3><form className={styles.form} onSubmit={submit}><label>Assunto<input value={draftName} onChange={(e) => setDraftName(e.target.value)} required /></label><label>Mensagem<input value={draftDetail} onChange={(e) => setDraftDetail(e.target.value)} required /></label><button className={styles.primaryButton}>Enviar mensagem de demonstração</button></form></section>}
          {notice && <p className={styles.liveNotice} role="status">{notice}</p>}
          <footer className={styles.footer}>Centro Educacional Pincel Mágico · Protótipo funcional · <a href="/pincelmagico">Site institucional</a></footer>
        </div>
      </main>
    </div>
  );
}
