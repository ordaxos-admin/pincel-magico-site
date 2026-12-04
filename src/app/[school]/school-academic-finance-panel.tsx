"use client";

import { formatDateBR } from "@/lib/format";
import { useDemoViewerStudentId } from "./demo-viewer";
import { useMemo, useState, type FormEvent } from "react";
import type { SchoolOperationsData, SchoolRole } from "@/lib/school-domain";
import {
  calculateChargeBalance,
  calculateReportCard,
  generateMonthlyCharges,
  registerPayment,
  resolveReportCardGrade,
  upsertGrade,
} from "@/lib/school-academic-finance.mjs";
import { createSchoolSubject, getClassesAssignedToStaff } from "@/lib/school-registry.mjs";
import styles from "@/components/portal/ui.module.css";
import StatusPill from "@/components/portal/status-pill";

type Module = "mensalidades" | "disciplinas" | "avaliacoes" | "boletim";
type Props = {
  module: Module;
  role: SchoolRole;
  data: SchoolOperationsData;
  onPatch: (patch: Partial<SchoolOperationsData>) => void;
};

const localDate = () => {
  const date = new Date();
  return date.getFullYear() + "-" + String(date.getMonth() + 1).padStart(2, "0") + "-" + String(date.getDate()).padStart(2, "0");
};
const competenceNow = () => localDate().slice(0, 7);
const money = (value: number) => value.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

export default function SchoolAcademicFinancePanel({ module, role, data, onPatch }: Props) {
  const learnerMode = role === "guardian" || role === "student";
  const canManageFinance = role === "school_admin" || role === "finance";
  const canManageAcademic = role === "school_admin" || role === "coordinator" || role === "teacher";
  const canManageSubjects = role === "school_admin" || role === "coordinator";
  const [competence, setCompetence] = useState(competenceNow);
  const [planStudentId, setPlanStudentId] = useState("1");
  const [planAmount, setPlanAmount] = useState("480");
  const [planDueDay, setPlanDueDay] = useState("10");
  const [planDiscount, setPlanDiscount] = useState("0");
  const [paymentChargeId, setPaymentChargeId] = useState("");
  const [paymentAmount, setPaymentAmount] = useState("");
  const [paymentMethod, setPaymentMethod] = useState("PIX");
  const [subjectName, setSubjectName] = useState("");
  const [subjectStage, setSubjectStage] = useState("Ensino Fundamental");
  const [subjectWeeklyHours, setSubjectWeeklyHours] = useState("2");
  const [assessmentTitle, setAssessmentTitle] = useState("");
  const [assessmentSubjectId, setAssessmentSubjectId] = useState("1");
  const [assessmentClass, setAssessmentClass] = useState("3º ano · Turma A");
  const [assessmentTermId, setAssessmentTermId] = useState("1");
  const [assessmentDate, setAssessmentDate] = useState(localDate());
  const [assessmentWeight, setAssessmentWeight] = useState("1");
  const [termLabel, setTermLabel] = useState("");
  const [termYear, setTermYear] = useState(String(new Date().getFullYear()));
  const [termStart, setTermStart] = useState(localDate());
  const [termEnd, setTermEnd] = useState(localDate());
  const [gradeAssessmentId, setGradeAssessmentId] = useState("");
  const [gradeStudentId, setGradeStudentId] = useState("1");
  const [gradeScore, setGradeScore] = useState("");
  const [gradeFeedback, setGradeFeedback] = useState("");
  const [reportStudentId, setReportStudentId] = useState(learnerMode ? "1" : String(data.students[0]?.id ?? ""));
  const [reportTermId, setReportTermId] = useState("1");
  const [message, setMessage] = useState("");

  const [viewerStudentId] = useDemoViewerStudentId();
  const linkedStudent = data.students.find((student) => student.id === viewerStudentId);
  const studentOptions = learnerMode
    ? linkedStudent ? [linkedStudent] : []
    : data.students;
  const classScopedRole = role === "teacher" || role === "coordinator";
  const availableClasses = classScopedRole
    ? getClassesAssignedToStaff(data.classes, data.staff, role === "teacher" ? 1 : 2)
    : data.classes.filter((schoolClass) => schoolClass.status === "Ativa");
  const belongsToLinkedStudent = (record: { studentId?: number | null; student?: string }) =>
    Boolean(linkedStudent && (
      record.studentId === linkedStudent.id ||
      (!Number.isSafeInteger(record.studentId) && record.student === linkedStudent.name)
    ));
  const visibleCharges = data.bills.filter((item) =>
    !learnerMode || belongsToLinkedStudent(item)
  );
  const visiblePlans = data.billingPlans.filter((item) =>
    !learnerMode || Boolean(linkedStudent && item.studentId === linkedStudent.id)
  );
  const reportStudent = studentOptions.find((item) => item.id === (learnerMode ? 1 : Number(reportStudentId)));
  const report = calculateReportCard({
    studentId: reportStudent?.id ?? 0,
    className: reportStudent?.className ?? "",
    termId: Number(reportTermId),
    assessments: data.assessments,
    grades: data.grades,
    subjects: data.subjects,
  });
  const activeSubjects = data.subjects.filter((item) => item.status !== "Inativa");
  const selectedAssessment = data.assessments.find((item) => item.id === Number(gradeAssessmentId));
  const gradeStudents = selectedAssessment
    ? studentOptions.filter((student) => student.className === selectedAssessment.className)
    : [];
  const openCharges = visibleCharges.filter((item) => calculateChargeBalance(item) > 0);
  const selectedCharge = visibleCharges.find((item) => item.id === Number(paymentChargeId));
  const visiblePayments = data.payments.filter((payment) =>
    !learnerMode || belongsToLinkedStudent(payment)
  );
  const chargesForCompetence = visibleCharges.filter((item) =>
    item.competence === competence || item.category === "Mensalidade" && item.competence === competence
  );
  const assessmentRows = useMemo(
    () => data.assessments.map((assessment) => {
      const subject = data.subjects.find((item) => item.id === assessment.subjectId);
      const term = data.academicTerms.find((item) => item.id === assessment.termId);
      const grades = data.grades.filter((item) => item.assessmentId === assessment.id);
      return { ...assessment, subject: subject?.name ?? "Disciplina removida", term: term?.label ?? "Período removido", gradeCount: grades.length };
    }),
    [data.assessments, data.subjects, data.academicTerms, data.grades],
  );

  function createPlan(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const student = data.students.find((item) => item.id === Number(planStudentId));
    const monthlyAmount = Number(planAmount);
    const dueDay = Number(planDueDay);
    const discountAmount = Number(planDiscount);
    if (!student || !Number.isFinite(monthlyAmount) || monthlyAmount <= 0 ||
        !Number.isFinite(discountAmount) || discountAmount < 0 || discountAmount >= monthlyAmount ||
        !Number.isInteger(dueDay) || dueDay < 1 || dueDay > 31) {
      setMessage("Confira estudante, valor mensal e dia de vencimento.");
      return;
    }
    if (data.billingPlans.some((plan) => plan.studentId === student.id && plan.status === "Ativo")) {
      setMessage("Este estudante já possui um plano mensal ativo na demonstração.");
      return;
    }
    onPatch({
      billingPlans: [...data.billingPlans, {
        id: Date.now(), studentId: student.id, student: student.name, monthlyAmount,
        dueDay, discountAmount, startCompetence: competence, status: "Ativo",
      }],
    });
    setMessage("Plano mensal demonstrativo criado.");
  }

  function generateCompetence() {
    try {
      let sequence = 0;
      const bills = generateMonthlyCharges(data.billingPlans, data.bills, competence, () => Date.now() + sequence++);
      const created = bills.length - data.bills.length;
      if (!created) {
        setMessage("Nenhuma nova mensalidade: os planos já foram gerados nesta competência ou não estão ativos.");
        return;
      }
      onPatch({ bills });
      setMessage(created + " mensalidade(s) gerada(s) para " + competence + ". Repetir a operação não duplica cobranças.");
    } catch {
      setMessage("Competência inválida. Use o formato AAAA-MM.");
    }
  }

  function submitPayment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    try {
      const result = registerPayment(data.bills, data.payments, {
        id: Date.now(),
        chargeId: Number(paymentChargeId),
        amount: Number(paymentAmount),
        paidAt: localDate(),
        method: paymentMethod,
      });
      onPatch({ bills: result.bills, payments: result.payments });
      setPaymentAmount("");
      setMessage(result.balance === 0
        ? "Cobrança quitada e recebimento registrado."
        : "Recebimento parcial registrado. Saldo restante: " + money(result.balance) + ".");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Não foi possível registrar o recebimento.");
    }
  }

  function createSubject(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canManageSubjects) return;
    try {
      const subjects = createSchoolSubject(data.subjects, {
        id: Date.now(), name: subjectName, stage: subjectStage,
        weeklyHours: Number(subjectWeeklyHours),
      });
      onPatch({ subjects });
      setSubjectName("");
      setSubjectWeeklyHours("2");
      setMessage("Disciplina cadastrada no currículo da escola.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Não foi possível cadastrar a disciplina.");
    }
  }

  function createAssessment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const subjectId = Number(assessmentSubjectId);
    const termId = Number(assessmentTermId);
    const weight = Number(assessmentWeight);
    const targetClass = availableClasses.find((item) => item.name === assessmentClass);
    if (!assessmentTitle.trim() || !targetClass || !activeSubjects.some((item) => item.id === subjectId) ||
        !data.academicTerms.some((item) => item.id === termId) ||
        !Number.isFinite(weight) || weight <= 0 || !/^\d{4}-\d{2}-\d{2}$/.test(assessmentDate)) {
      setMessage("Confira título, disciplina, período, data e peso da avaliação.");
      return;
    }
    onPatch({
      assessments: [...data.assessments, {
        id: Date.now(), title: assessmentTitle.trim(), subjectId, className: assessmentClass,
        classId: targetClass.id,
        termId, date: assessmentDate, weight, status: "Planejada",
      }],
    });
    setAssessmentTitle("");
    setMessage("Avaliação criada. Agora selecione-a para lançar as notas.");
  }

  function saveGrade(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    try {
      const assessmentId = Number(gradeAssessmentId);
      const studentId = Number(gradeStudentId);
      const assessment = data.assessments.find((item) => item.id === assessmentId);
      const student = data.students.find((item) => item.id === studentId);
      const allowedForTeacher = role !== "teacher" || availableClasses.some((item) => item.id === assessment?.classId);
      if (!assessment || !student || student.className !== assessment.className || !allowedForTeacher) {
        setMessage("Selecione uma avaliação e um estudante válidos.");
        return;
      }
      const grades = upsertGrade(data.grades, {
        id: Date.now(), assessmentId, studentId, score: Number(gradeScore),
        feedback: gradeFeedback, updatedAt: localDate(),
      });
      onPatch({
        grades,
        assessments: data.assessments.map((item) => item.id === assessmentId
          ? { ...item, status: "Aplicada" } : item),
      });
      setGradeScore("");
      setGradeFeedback("");
      setMessage("Nota registrada. O boletim será recalculado automaticamente.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Não foi possível registrar a nota.");
    }
  }

  if (module === "disciplinas") {
    return (
      <>
        {canManageSubjects && <section className={styles.panel}>
          <div className={styles.panelHead}><div><h3>Cadastrar disciplina</h3><p>O componente curricular cadastrado aqui será usado nas avaliações, notas e boletins.</p></div></div>
          <form className={styles.form} onSubmit={createSubject}>
            <label>Nome da disciplina<input value={subjectName} onChange={(event) => setSubjectName(event.target.value)} maxLength={120} required /></label>
            <label>Etapa de ensino<select value={subjectStage} onChange={(event) => setSubjectStage(event.target.value)}>
              <option>Educação Infantil</option><option>Ensino Fundamental</option><option>Transversal</option>
            </select></label>
            <label>Carga horária semanal<input type="number" min="1" max="40" step="1" value={subjectWeeklyHours} onChange={(event) => setSubjectWeeklyHours(event.target.value)} required /></label>
            <button className={styles.primaryButton} type="submit">Adicionar ao currículo</button>
          </form>
        </section>}
        <section className={styles.panel}>
          <div className={styles.panelHead}><div><h3>Matriz de disciplinas</h3><p>Cadastro central de componentes curriculares e carga horária semanal.</p></div></div>
          <div className={styles.tableWrap}><table><thead><tr><th>Disciplina</th><th>Etapa</th><th>Horas semanais</th><th>Status</th>{canManageSubjects && <th>Ação</th>}</tr></thead><tbody>
            {data.subjects.map((subject) => <tr key={subject.id}>
              <td>{subject.name}</td><td>{subject.stage}</td><td>{subject.weeklyHours}</td><td><StatusPill status={subject.status ?? "Ativa"} /></td>
              {canManageSubjects && <td><button className={styles.smallButton} onClick={() => onPatch({ subjects: data.subjects.map((item) => item.id === subject.id ? { ...item, status: item.status === "Inativa" ? "Ativa" : "Inativa" } : item) })}>{subject.status === "Inativa" ? "Reativar" : "Inativar"}</button></td>}
            </tr>)}
          </tbody></table></div>
        </section>
        {message && <p className={styles.liveNotice} role="status">{message}</p>}
      </>
    );
  }

  if (module === "mensalidades") {
    return (
      <>
        <section className={styles.panel}>
          <div className={styles.panelHead}><div><h3>Competência mensal</h3><p>Geração de cobrança recorrente por plano ativo. Nenhum pagamento é processado.</p></div></div>
          <div className={styles.form}>
            <label>Competência<input type="month" value={competence} onChange={(event) => setCompetence(event.target.value)} /></label>
            {canManageFinance && <button className={styles.primaryButton} type="button" onClick={generateCompetence}>Gerar mensalidades</button>}
            <div><strong>{chargesForCompetence.length}</strong><span> cobranças nesta competência</span></div>
            <div><strong>{openCharges.length}</strong><span> cobranças com saldo em aberto</span></div>
          </div>
        </section>
        {canManageFinance && <section className={styles.panel}>
          <div className={styles.panelHead}><div><h3>Criar plano de mensalidade</h3><p>Um plano ativo por estudante; o valor é usado na geração mensal.</p></div></div>
          <form className={styles.form} onSubmit={createPlan}>
            <label>Estudante<select value={planStudentId} onChange={(event) => setPlanStudentId(event.target.value)}>{data.students.map((student) => <option key={student.id} value={student.id}>{student.name} · {student.className}</option>)}</select></label>
            <label>Valor mensal (R$)<input type="number" min="0.01" step="0.01" value={planAmount} onChange={(event) => setPlanAmount(event.target.value)} required /></label>
            <label>Dia do vencimento<input type="number" min="1" max="31" step="1" value={planDueDay} onChange={(event) => setPlanDueDay(event.target.value)} required /></label>
            <label>Desconto / bolsa (R$)<input type="number" min="0" step="0.01" value={planDiscount} onChange={(event) => setPlanDiscount(event.target.value)} required /></label>
            <button className={styles.primaryButton} type="submit">Salvar plano demonstrativo</button>
          </form>
        </section>}
        <section className={styles.panel}>
          <div className={styles.panelHead}><div><h3>Planos recorrentes</h3><p>Cadastro de referência para gerar mensalidades sem duplicar competência.</p></div></div>
          <div className={styles.tableWrap}><table><thead><tr><th>Estudante</th><th>Valor mensal</th><th>Desconto</th><th>Valor líquido</th><th>Vencimento</th><th>Início</th><th>Status</th></tr></thead>
            <tbody>{visiblePlans.map((plan) => <tr key={plan.id}><td>{plan.student}</td><td>{money(plan.monthlyAmount)}</td><td>{money(plan.discountAmount)}</td><td>{money(plan.monthlyAmount - plan.discountAmount)}</td><td>Dia {plan.dueDay}</td><td>{plan.startCompetence}</td><td><StatusPill status={plan.status} /></td></tr>)}</tbody>
          </table></div>
        </section>
        <section className={styles.panel}>
          <div className={styles.panelHead}><div><h3>Cobranças e saldos</h3><p>Mensalidades originadas pelos planos e registros antigos preservados.</p></div></div>
          <div className={styles.tableWrap}><table><thead><tr><th>Estudante</th><th>Competência</th><th>Vencimento</th><th>Valor</th><th>Pago</th><th>Saldo</th><th>Status</th></tr></thead>
            <tbody>{visibleCharges.filter((charge) => charge.category === "Mensalidade" || charge.competence).map((charge) => {
              const balance = calculateChargeBalance(charge);
              const paid = charge.amount - balance;
              return <tr key={charge.id}><td>{charge.student}</td><td>{charge.competence ?? "Histórico"}</td><td>{formatDateBR(charge.due)}</td><td>{money(charge.amount)}</td><td>{money(paid)}</td><td>{money(balance)}</td><td><StatusPill status={charge.status} /></td></tr>;
            })}</tbody>
          </table></div>
        </section>
        {canManageFinance && <section className={styles.panel}>
          <div className={styles.panelHead}><div><h3>Registrar recebimento</h3><p>Registra pagamento total ou parcial no histórico, sem integrar gateway.</p></div></div>
          <form className={styles.form} onSubmit={submitPayment}>
            <label>Cobrança<select value={paymentChargeId} onChange={(event) => setPaymentChargeId(event.target.value)} required>
              <option value="">Selecione uma cobrança</option>
              {openCharges.map((charge) => <option key={charge.id} value={charge.id}>{charge.student} · {charge.reference} · saldo {money(calculateChargeBalance(charge))}</option>)}
            </select></label>
            <label>Valor recebido (R$)<input type="number" min="0.01" step="0.01" max={selectedCharge ? calculateChargeBalance(selectedCharge) : undefined} value={paymentAmount} onChange={(event) => setPaymentAmount(event.target.value)} required /></label>
            <label>Meio de recebimento<select value={paymentMethod} onChange={(event) => setPaymentMethod(event.target.value)}><option>PIX</option><option>Dinheiro</option><option>Transferência</option><option>Cartão · demonstração</option><option>Outro</option></select></label>
            <button className={styles.primaryButton} type="submit">Registrar recebimento</button>
          </form>
          <h3>Histórico de recebimentos</h3>
          <div className={styles.tableWrap}><table><thead><tr><th>Estudante</th><th>Data</th><th>Meio</th><th>Valor</th></tr></thead><tbody>
            {visiblePayments.map((payment) => <tr key={payment.id}><td>{payment.student}</td><td>{formatDateBR(payment.paidAt)}</td><td>{payment.method}</td><td>{money(payment.amount)}</td></tr>)}
          </tbody></table></div>
        </section>}
        {learnerMode && <section className={styles.panel}>
          <div className={styles.panelHead}><div><h3>Histórico de pagamentos</h3><p>Comprovantes e baixas são apenas registros fictícios deste protótipo.</p></div></div>
          <div className={styles.tableWrap}><table><thead><tr><th>Data</th><th>Meio</th><th>Valor</th><th>Referência</th></tr></thead><tbody>
            {visiblePayments.map((payment) => {
              const charge = visibleCharges.find((item) => item.id === payment.chargeId);
              return <tr key={payment.id}><td>{formatDateBR(payment.paidAt)}</td><td>{payment.method}</td><td>{money(payment.amount)}</td><td>{charge?.reference ?? "Cobrança escolar"}</td></tr>;
            })}
          </tbody></table></div>
        </section>}
        {message && <p className={styles.liveNotice} role="status">{message}</p>}
      </>
    );
  }

  if (module === "avaliacoes") {
    return (
      <>
        {canManageAcademic && <section className={styles.panel}>
          <div className={styles.panelHead}><div><h3>Períodos letivos</h3><p>Cadastre bimestres, trimestres ou semestres conforme a organização validada pela escola.</p></div></div>
          <form className={styles.form} onSubmit={(event) => {
            event.preventDefault();
            const year = Number(termYear);
            if (!termLabel.trim() || !Number.isInteger(year) || year < 2000 || year > 2100 ||
                !/^\d{4}-\d{2}-\d{2}$/.test(termStart) || !/^\d{4}-\d{2}-\d{2}$/.test(termEnd) ||
                termEnd < termStart || data.academicTerms.some((term) => term.label.toLocaleLowerCase("pt-BR") === termLabel.trim().toLocaleLowerCase("pt-BR"))) {
              setMessage("Confira nome, ano e intervalo do período. Não cadastre períodos duplicados.");
              return;
            }
            const term = { id: Date.now(), label: termLabel.trim(), year, startDate: termStart, endDate: termEnd, status: "Planejado" };
            onPatch({ academicTerms: [...data.academicTerms, term] });
            setTermLabel("");
            setAssessmentTermId(String(term.id));
            setReportTermId(String(term.id));
            setMessage("Período letivo cadastrado.");
          }}>
            <label>Nome do período<input value={termLabel} onChange={(event) => setTermLabel(event.target.value)} placeholder="Ex.: 1º Bimestre 2027" required /></label>
            <label>Ano letivo<input type="number" min="2000" max="2100" value={termYear} onChange={(event) => setTermYear(event.target.value)} required /></label>
            <label>Início<input type="date" value={termStart} onChange={(event) => setTermStart(event.target.value)} required /></label>
            <label>Fim<input type="date" value={termEnd} onChange={(event) => setTermEnd(event.target.value)} required /></label>
            <button className={styles.primaryButton} type="submit">Cadastrar período</button>
          </form>
          <div className={styles.tableWrap}><table><thead><tr><th>Período</th><th>Ano</th><th>Início</th><th>Fim</th><th>Status</th></tr></thead><tbody>
            {data.academicTerms.map((term) => <tr key={term.id}><td>{term.label}</td><td>{term.year}</td><td>{formatDateBR(term.startDate)}</td><td>{formatDateBR(term.endDate)}</td><td><StatusPill status={term.status} /></td></tr>)}
          </tbody></table></div>
        </section>}
        {canManageAcademic && <section className={styles.panel}>
          <div className={styles.panelHead}><div><h3>Cadastrar avaliação</h3><p>Associe instrumento, disciplina, turma, período e peso.</p></div></div>
          <form className={styles.form} onSubmit={createAssessment}>
            <label>Nome da avaliação<input value={assessmentTitle} onChange={(event) => setAssessmentTitle(event.target.value)} maxLength={120} required /></label>
            <label>Disciplina<select value={assessmentSubjectId} onChange={(event) => setAssessmentSubjectId(event.target.value)}>{activeSubjects.map((subject) => <option key={subject.id} value={subject.id}>{subject.name}</option>)}</select></label>
            <label>Turma<select value={assessmentClass} onChange={(event) => setAssessmentClass(event.target.value)}>{availableClasses.map((schoolClass) => <option key={schoolClass.id}>{schoolClass.name}</option>)}</select></label>
            <label>Período<select value={assessmentTermId} onChange={(event) => setAssessmentTermId(event.target.value)}>{data.academicTerms.map((term) => <option key={term.id} value={term.id}>{term.label}</option>)}</select></label>
            <label>Data<input type="date" value={assessmentDate} onChange={(event) => setAssessmentDate(event.target.value)} required /></label>
            <label>Peso<input type="number" min="0.01" step="0.01" value={assessmentWeight} onChange={(event) => setAssessmentWeight(event.target.value)} required /></label>
            <button className={styles.primaryButton} type="submit">Cadastrar avaliação</button>
          </form>
        </section>}
        <section className={styles.panel}>
          <div className={styles.panelHead}><div><h3>Avaliações cadastradas</h3><p>As notas são ligadas à avaliação e ao estudante. Uma única nota por combinação.</p></div></div>
          <div className={styles.tableWrap}><table><thead><tr><th>Avaliação</th><th>Disciplina</th><th>Turma</th><th>Data</th><th>Período</th><th>Peso</th><th>Status</th><th>Notas</th></tr></thead><tbody>
            {assessmentRows.map((assessment) => <tr key={assessment.id}><td>{assessment.title}</td><td>{assessment.subject}</td><td>{assessment.className}</td><td>{formatDateBR(assessment.date)}</td><td>{assessment.term}</td><td>{assessment.weight}</td><td><StatusPill status={assessment.status} /></td><td>{assessment.gradeCount}</td></tr>)}
          </tbody></table></div>
        </section>
        {canManageAcademic && <section className={styles.panel}>
          <div className={styles.panelHead}><div><h3>Lançamento de notas</h3><p>Notas de 0 a 10. Reenviar para o mesmo estudante atualiza o registro existente.</p></div></div>
          <form className={styles.form} onSubmit={saveGrade}>
            <label>Avaliação<select value={gradeAssessmentId} onChange={(event) => { setGradeAssessmentId(event.target.value); const item = data.assessments.find((assessment) => assessment.id === Number(event.target.value)); if (item) setGradeStudentId(String(data.students.find((student) => student.className === item.className)?.id ?? "")); }} required><option value="">Selecione</option>{data.assessments.map((assessment) => <option key={assessment.id} value={assessment.id}>{assessment.title} · {assessment.className}</option>)}</select></label>
            <label>Estudante<select value={gradeStudentId} onChange={(event) => setGradeStudentId(event.target.value)} required>{gradeStudents.map((student) => <option key={student.id} value={student.id}>{student.name}</option>)}</select></label>
            <label>Nota (0 a 10)<input type="number" min="0" max="10" step="0.01" value={gradeScore} onChange={(event) => setGradeScore(event.target.value)} required /></label>
            <label>Observação<input value={gradeFeedback} onChange={(event) => setGradeFeedback(event.target.value)} maxLength={240} /></label>
            <button className={styles.primaryButton} type="submit" disabled={!gradeAssessmentId || !gradeStudentId}>Salvar nota</button>
          </form>
        </section>}
        {message && <p className={styles.liveNotice} role="status">{message}</p>}
      </>
    );
  }

  return (
    <>
      <section className={styles.panel}>
        <div className={styles.panelHead}><div><h3>Identificação do boletim</h3><p>As médias são calculadas a partir das avaliações e seus pesos; não existe média gravada em duplicidade.</p></div></div>
        <div className={styles.form}>
          <label>Estudante<select disabled={learnerMode} value={learnerMode ? "1" : reportStudentId} onChange={(event) => setReportStudentId(event.target.value)}>{studentOptions.map((student) => <option key={student.id} value={student.id}>{student.name} · {student.className}</option>)}</select></label>
          <label>Período letivo<select value={reportTermId} onChange={(event) => setReportTermId(event.target.value)}>{data.academicTerms.map((term) => <option key={term.id} value={term.id}>{term.label}</option>)}</select></label>
        </div>
        <div className={styles.reportGrid} style={{ marginTop: 16 }}>
          <article><strong>{report.overallAverage === null ? "—" : report.overallAverage.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</strong><span>Média geral do período</span></article>
          <article><strong>{report.completedAssessments}</strong><span>Notas lançadas</span></article>
          <article><strong>{report.pendingAssessments}</strong><span>Avaliações sem nota</span></article>
        </div>
      </section>
      <section className={styles.panel}>
        <div className={styles.panelHead}><div><h3>Resultado por disciplina</h3><p>Sem nota lançada, o boletim mostra pendência em vez de inventar média.</p></div></div>
        <div className={styles.tableWrap}><table><thead><tr><th>Componente curricular</th><th>Notas lançadas</th><th>Pendentes</th><th>Média ponderada</th></tr></thead><tbody>
          {report.subjects.map((subject) => <tr key={subject.subjectId}><td>{subject.subject}</td><td>{subject.completedAssessments}</td><td>{subject.pendingAssessments}</td><td>{subject.average === null ? "Aguardando lançamento" : subject.average.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td></tr>)}
        </tbody></table></div>
      </section>
      <section className={styles.panel}>
        <div className={styles.panelHead}><div><h3>Detalhamento das avaliações</h3><p>Registros que compõem o cálculo do período selecionado.</p></div></div>
        <div className={styles.tableWrap}><table><thead><tr><th>Avaliação</th><th>Disciplina</th><th>Data</th><th>Peso</th><th>Nota</th><th>Observação</th></tr></thead><tbody>
          {data.assessments.filter((assessment) => assessment.className === reportStudent?.className && assessment.termId === Number(reportTermId)).map((assessment) => {
            const subject = data.subjects.find((item) => item.id === assessment.subjectId);
            const resolution = resolveReportCardGrade(data.grades, reportStudent?.id ?? 0, assessment.id);
            const grade = resolution.status === "valid" ? resolution.grade : null;
            const gradeLabel = grade
              ? grade.score.toLocaleString("pt-BR", { maximumFractionDigits: 2 })
              : resolution.status === "ambiguous" ? "Duplicada — revisar"
                : resolution.status === "invalid" ? "Inválida — revisar"
                  : "Pendente";
            const feedback = grade
              ? grade.feedback ?? "—"
              : resolution.status === "missing" ? "—" : "Revisar cadastro antes de divulgar.";
            return <tr key={assessment.id}><td>{assessment.title}</td><td>{subject?.name ?? "—"}</td><td>{formatDateBR(assessment.date)}</td><td>{assessment.weight}</td><td>{gradeLabel}</td><td>{feedback}</td></tr>;
          })}
        </tbody></table></div>
      </section>
    </>
  );
}
