"use client";

import { useMemo, useState } from "react";
import type { SchoolOperationsData, SchoolRole } from "@/lib/school-domain";
import { buildClassDailyAttendance, getAttendanceSummary, getClassesAssignedToStaff, recordAttendance } from "@/lib/school-registry.mjs";
import styles from "./school-operations-demo.module.css";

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
  const linkedStudent = data.students.find((student) => student.id === 1);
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
                : <span className={styles.pill}>{row.status}</span>}
              </td>
            </tr>)}</tbody>
          </table></div>}
      </section>
      {message && <p className={styles.liveNotice} role="status">{message}</p>}
    </>
  );
}
