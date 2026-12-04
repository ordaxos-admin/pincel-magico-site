"use client";

import { useMemo, useState } from "react";
import { useDemoViewerStudentId } from "./demo-viewer";
import type { SchoolOperationsData, SchoolRole } from "@/lib/school-domain";
import { buildClassDailyAttendance, getAttendanceSummary, getClassesAssignedToStaff, getMonthlyAttendanceSummary, recordAttendance } from "@/lib/school-registry.mjs";
import styles from "@/components/portal/ui.module.css";
import StatusPill from "@/components/portal/status-pill";

type Props = {
  role: SchoolRole;
  data: SchoolOperationsData;
  onPatch: (patch: Partial<SchoolOperationsData>) => void;
};

const localDate = () => {
  const date = new Date();
  return date.getFullYear() + "-" + String(date.getMonth() + 1).padStart(2, "0") + "-" + String(date.getDate()).padStart(2, "0");
};
const MARKS = ["Presente", "Falta", "Falta justificada", "Atrasado"] as const;

export default function SchoolAttendancePanel({ role, data, onPatch }: Props) {
  const learnerMode = role === "student" || role === "guardian";
  const canManage = ["school_admin", "secretary", "coordinator", "teacher"].includes(role);
  const [viewerStudentId] = useDemoViewerStudentId();
  const linkedStudent = data.students.find((student) => student.id === viewerStudentId);
  const classScopedRole = role === "teacher" || role === "coordinator";
  const assignedClasses = classScopedRole
    ? getClassesAssignedToStaff(data.classes, data.staff, role === "teacher" ? 1 : 2)
    : data.classes.filter((schoolClass) => schoolClass.status === "Ativa");
  const availableClasses = learnerMode
    ? assignedClasses.filter((schoolClass) =>
        schoolClass.id === linkedStudent?.classId || (!linkedStudent?.classId && schoolClass.name === linkedStudent?.className)
      )
    : assignedClasses;
  const [selectedClassId, setSelectedClassId] = useState(() => String(
    learnerMode ? linkedStudent?.classId ?? availableClasses[0]?.id ?? "" : availableClasses[0]?.id ?? ""
  ));
  const [date, setDate] = useState(localDate());
  const [month, setMonth] = useState(localDate().slice(0, 7));
  const [message, setMessage] = useState("");
  const selectedClass = availableClasses.find((item) => item.id === Number(selectedClassId));
  const visibleStudents = useMemo(() => data.students.filter((student) => {
    if (learnerMode) return student.id === linkedStudent?.id;
    if (!selectedClass) return false;
    return student.classId === selectedClass.id ||
      (!Number.isSafeInteger(student.classId) && student.className === selectedClass.name);
  }), [data.students, learnerMode, linkedStudent?.id, selectedClass]);
  const rows = useMemo(() => selectedClass
    ? buildClassDailyAttendance(data.attendance, visibleStudents, selectedClass, date)
    : [], [data.attendance, visibleStudents, selectedClass, date]);
  const scopedAttendance = learnerMode
    ? data.attendance.filter((item) => item.studentId === linkedStudent?.id || (!item.studentId && item.student === linkedStudent?.name))
    : data.attendance;
  const summary = selectedClass
    ? getAttendanceSummary(scopedAttendance, { classId: selectedClass.id, date })
    : { total: 0, present: 0, absent: 0, excused: 0, late: 0, attendanceRate: 0 };
  const monthlySummary = useMemo(() => selectedClass
    ? getMonthlyAttendanceSummary(scopedAttendance, visibleStudents, {
        classId: selectedClass.id,
        className: selectedClass.name,
        month,
      })
    : { total: 0, present: 0, absent: 0, excused: 0, late: 0, daysWithRecords: 0, studentsWithRecords: 0, attendanceRate: 0, students: [] },
  [data.attendance, visibleStudents, selectedClass, learnerMode, linkedStudent?.id, month]);
  const unmarked = rows.filter((item) => item.status === "Sem registro").length;

  function updateMark(row: (typeof rows)[number], status: string) {
    if (!canManage || !MARKS.includes(status as (typeof MARKS)[number])) return;
    try {
      const attendance = recordAttendance(data.attendance, {
        id: Date.now(),
        studentId: row.studentId,
        student: row.student,
        classId: row.classId,
        className: row.className,
        date,
        status,
      });
      onPatch({ attendance });
      setMessage("Frequência diária salva no histórico.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Não foi possível salvar a frequência.");
    }
  }

  return (
    <>
      <section className={styles.panel}>
        <div className={styles.panelHead}>
          <div><h3>Chamada diária</h3><p>Um registro por estudante, turma e data. Alterar a marcação atualiza o dia, sem apagar o histórico de outros dias.</p></div>
        </div>
        <div className={styles.form}>
          {!learnerMode && <label>Turma<select value={selectedClassId} onChange={(event) => setSelectedClassId(event.target.value)}>
            {availableClasses.map((schoolClass) => <option key={schoolClass.id} value={schoolClass.id}>{schoolClass.name} · {schoolClass.year}</option>)}
          </select></label>}
          <label>Data da chamada<input type="date" value={date} onChange={(event) => setDate(event.target.value)} /></label>
          <div><strong>{rows.length}</strong><span> estudantes na lista</span></div>
          <div><strong>{summary.present}</strong><span> presentes</span></div>
          <div><strong>{summary.absent + summary.excused}</strong><span> faltas</span></div>
          <div><strong>{summary.late}</strong><span> atrasos</span></div>
          {!learnerMode && <div><strong>{unmarked}</strong><span> sem registro</span></div>}
        </div>
      </section>
      <section className={styles.panel}>
        <div className={styles.panelHead}>
          <div><h3>{selectedClass?.name ?? "Turma não vinculada"}</h3><p>{canManage ? "Registre a situação de cada estudante para a data selecionada." : "Consulta somente do estudante vinculado a este perfil."}</p></div>
        </div>
        {!selectedClass ? <p className={styles.empty}>Não há turma ativa vinculada a este perfil.</p> :
          <div className={styles.tableWrap}><table>
            <thead><tr><th>Estudante</th><th>Turma</th><th>Situação do dia</th></tr></thead>
            <tbody>{rows.map((row) => <tr key={row.studentId}>
              <td>{row.student}</td><td>{row.className}</td>
              <td>{canManage
                ? <select aria-label={"Frequência de " + row.student} value={row.status} onChange={(event) => updateMark(row, event.target.value)}>
                    <option value="Sem registro">Sem registro</option>
                    {MARKS.map((status) => <option key={status} value={status}>{status}</option>)}
                  </select>
                : <StatusPill status={row.status} />}
              </td>
            </tr>)}</tbody>
          </table></div>}
      </section>
      <section className={styles.panel}>
        <div className={styles.panelHead}>
          <div>
            <h3>Histórico mensal</h3>
            <p>Resumo calculado apenas com as marcações registradas. Dias sem lançamento não são tratados como falta nem como dia letivo.</p>
          </div>
        </div>
        <div className={styles.form}>
          <label>Mês de referência<input aria-label="Mês do histórico de frequência" type="month" value={month} onChange={(event) => setMonth(event.target.value)} /></label>
        </div>
        <div className={styles.stats}>
          <article><span>Dias com registros</span><strong>{monthlySummary.daysWithRecords}</strong><small>no mês selecionado</small></article>
          <article><span>Marcações</span><strong>{monthlySummary.total}</strong><small>registros válidos</small></article>
          <article><span>Presenças</span><strong>{monthlySummary.present}</strong><small>marcações de presença</small></article>
          <article><span>Faltas</span><strong>{monthlySummary.absent}</strong><small>sem justificativa</small></article>
          <article><span>Presença nos registros</span><strong>{monthlySummary.attendanceRate}%</strong><small>não é índice oficial de frequência</small></article>
        </div>
        {!monthlySummary.total ? <p className={styles.empty}>Nenhuma marcação encontrada para este mês e esta turma.</p> : <>
          <div className={styles.tableWrap}>
            <table>
              <thead><tr><th>Estudante</th><th>Registros</th><th>Presenças</th><th>Faltas</th><th>Justificadas</th><th>Atrasos</th><th>Presença nos registros</th></tr></thead>
              <tbody>{monthlySummary.students.map((student) => <tr key={student.studentId}>
                <td>{student.student}</td>
                <td>{student.total}</td>
                <td>{student.present}</td>
                <td>{student.absent}</td>
                <td>{student.excused}</td>
                <td>{student.late}</td>
                <td>{student.attendanceRate}%</td>
              </tr>)}</tbody>
            </table>
          </div>
          <p className={styles.muted}>Estudantes sem marcações continuam listados com zero registros. A consolidação não presume calendário, carga horária, tolerância de atraso ou critério de aprovação.</p>
        </>}
      </section>
      {message && <p className={styles.liveNotice} role="status">{message}</p>}
    </>
  );
}
