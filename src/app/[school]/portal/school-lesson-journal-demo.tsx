"use client";

import { useMemo, useState, type FormEvent } from "react";
import { useDemoViewerStudentId } from "../demo-viewer";
import type { SchoolOperationsData, SchoolRole } from "@/lib/school-domain";
import { formatDateBR } from "@/lib/format";
import { getClassesAssignedToStaff } from "@/lib/school-registry.mjs";
import { getSchoolLessonJournalForClass, saveSchoolLessonJournalEntry } from "@/lib/school-lesson-journal.mjs";
import ui from "@/components/portal/ui.module.css";

type Props = {
  role: Extract<SchoolRole, "teacher" | "student">;
  data: SchoolOperationsData;
  onPatch: (patch: Partial<SchoolOperationsData>) => void;
};

const localDate = () => {
  const date = new Date();
  return date.getFullYear() + "-" + String(date.getMonth() + 1).padStart(2, "0") + "-" + String(date.getDate()).padStart(2, "0");
};

export default function SchoolLessonJournalDemo({ role, data, onPatch }: Props) {
  const isTeacher = role === "teacher";
  const [viewerStudentId] = useDemoViewerStudentId();
  const linkedStudent = data.students.find((student) => student.id === viewerStudentId);
  const teacher = data.staff.find((member) => member.id === 1 && member.status === "Ativa");
  const availableClasses = isTeacher
    ? getClassesAssignedToStaff(data.classes, data.staff, 1)
    : data.classes.filter((item) => item.status === "Ativa" && (
        item.id === linkedStudent?.classId || (!linkedStudent?.classId && item.name === linkedStudent?.className)
      ));
  const [selectedClassId, setSelectedClassId] = useState(() => String(
    isTeacher ? availableClasses[0]?.id ?? "" : linkedStudent?.classId ?? availableClasses[0]?.id ?? ""
  ));
  const [month, setMonth] = useState(localDate().slice(0, 7));
  const [lessonDate, setLessonDate] = useState(localDate());
  const [subjectId, setSubjectId] = useState("1");
  const [content, setContent] = useState("");
  const [activities, setActivities] = useState("");
  const [homework, setHomework] = useState("");
  const [notes, setNotes] = useState("");
  const [editingId, setEditingId] = useState<number | null>(null);
  const [message, setMessage] = useState("");

  const selectedClass = availableClasses.find((item) => item.id === Number(selectedClassId));
  const subjects = useMemo(() => data.subjects.filter((item) => item.status !== "Inativa"), [data.subjects]);
  const selectedSubject = subjects.find((item) => item.id === Number(subjectId)) ?? subjects[0];
  const entries = useMemo(() => selectedClass
    ? getSchoolLessonJournalForClass(data.lessonJournal, selectedClass.id, { month })
    : [], [data.lessonJournal, selectedClass, month]);

  function resetForm() {
    setEditingId(null);
    setContent("");
    setActivities("");
    setHomework("");
    setNotes("");
    setLessonDate(localDate());
  }

  function saveLesson(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!isTeacher || !teacher || !selectedClass || !selectedSubject) {
      setMessage("Selecione uma turma e uma disciplina atribuídas ao docente.");
      return;
    }
    try {
      const timestamp = new Date().toISOString();
      const existing = editingId === null
        ? null
        : data.lessonJournal.find((item) => item.id === editingId) ?? null;
      const lessonJournal = saveSchoolLessonJournalEntry(data.lessonJournal, {
        id: editingId ?? Date.now(),
        classId: selectedClass.id,
        className: selectedClass.name,
        subjectId: selectedSubject.id,
        subject: selectedSubject.name,
        teacherId: teacher.id,
        teacher: teacher.name,
        lessonDate,
        content,
        activities,
        homework,
        notes,
        createdAt: existing?.createdAt ?? timestamp,
        updatedAt: timestamp,
      }, {
        role: "teacher",
        staffId: teacher.id,
        name: teacher.name,
        assignedClassIds: selectedClass ? [selectedClass.id] : [],
      });
      onPatch({ lessonJournal });
      resetForm();
      setMonth(lessonDate.slice(0, 7));
      setMessage(editingId === null ? "Registro de aula salvo nesta demonstração." : "Registro de aula atualizado nesta demonstração.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Não foi possível salvar o diário de aula.");
    }
  }

  function editLesson(entry: (typeof entries)[number]) {
    if (!isTeacher || entry.teacherId !== teacher?.id) return;
    setEditingId(entry.id);
    setSelectedClassId(String(entry.classId));
    setSubjectId(String(entry.subjectId));
    setLessonDate(entry.lessonDate);
    setMonth(entry.lessonDate.slice(0, 7));
    setContent(entry.content);
    setActivities(entry.activities);
    setHomework(entry.homework);
    setNotes(entry.notes);
    setMessage("Editando o registro selecionado. Turma, disciplina e data permanecem vinculadas.");
  }

  return (
    <>
      <section className={ui.panel}>
        <div className={ui.panelHead}>
          <div>
            <h3>Diário de aula</h3>
            <p>{isTeacher
              ? "Registre o conteúdo efetivamente trabalhado, as atividades realizadas e as orientações para casa."
              : "Consulte o conteúdo das aulas registrado para a turma vinculada ao estudante."}</p>
          </div>
        </div>
        <div className={ui.form}>
          {isTeacher && <label>Turma<select value={selectedClassId} onChange={(event) => { setSelectedClassId(event.target.value); resetForm(); }}>
            {availableClasses.map((schoolClass) => <option key={schoolClass.id} value={schoolClass.id}>{schoolClass.name}</option>)}
          </select></label>}
          <label>Mês do histórico<input aria-label="Mês do diário de aula" type="month" value={month} onChange={(event) => setMonth(event.target.value)} /></label>
          {!isTeacher && <div><strong>{selectedClass?.name ?? "Turma não vinculada"}</strong><span> Conteúdo da turma de {linkedStudent?.name ?? "estudante"}</span></div>}
          <div><strong>{entries.length}</strong><span> registros neste mês</span></div>
        </div>
        {!selectedClass && <p className={ui.empty}>Nenhuma turma ativa está vinculada a este perfil.</p>}
        {isTeacher && selectedClass && <form className={ui.form} onSubmit={saveLesson}>
          <label>Data da aula<input type="date" value={lessonDate} onChange={(event) => setLessonDate(event.target.value)} required /></label>
          <label>Componente curricular<select value={selectedSubject?.id ?? ""} onChange={(event) => setSubjectId(event.target.value)} required>
            {subjects.map((subject) => <option key={subject.id} value={subject.id}>{subject.name}</option>)}
          </select></label>
          <label>Conteúdo ministrado<textarea value={content} onChange={(event) => setContent(event.target.value)} maxLength={3000} placeholder="Descreva o conteúdo efetivamente trabalhado em aula." required /></label>
          <label>Atividades e estratégias<textarea value={activities} onChange={(event) => setActivities(event.target.value)} maxLength={3000} placeholder="Registre explicações, exercícios, experiências ou dinâmicas realizadas." /></label>
          <label>Orientações para casa<textarea value={homework} onChange={(event) => setHomework(event.target.value)} maxLength={1500} placeholder="Tarefa ou leitura recomendada, caso exista." /></label>
          <label>Observações pedagógicas<textarea value={notes} onChange={(event) => setNotes(event.target.value)} maxLength={3000} placeholder="Observações da aula, sem dados pessoais sensíveis." /></label>
          <button className={ui.primaryButton} type="submit">{editingId === null ? "Salvar registro da aula" : "Salvar alterações do registro"}</button>
          {editingId !== null && <button className={ui.secondaryButton} type="button" onClick={resetForm}>Cancelar edição</button>}
        </form>}
      </section>
      <section className={ui.panel}>
        <div className={ui.panelHead}>
          <div><h3>Registros do período</h3><p>O diário registra conteúdo e orientações. Não calcula carga horária, presença, nota ou aprovação.</p></div>
        </div>
        {entries.length === 0 ? <p className={ui.empty}>Nenhum registro de aula encontrado para este mês e turma.</p> : <div className={ui.messageList}>
          {entries.map((entry) => <article key={entry.id}>
            <strong>{entry.subject} · {formatDateBR(entry.lessonDate)}</strong>
            <span>{entry.className} · Docente: {entry.teacher} · Versão {entry.revision} · Atualizado em {formatDateBR(entry.updatedAt.slice(0, 10))}</span>
            <p><b>Conteúdo ministrado</b><br />{entry.content}</p>
            {entry.activities && <p><b>Atividades e estratégias</b><br />{entry.activities}</p>}
            {entry.homework && <p><b>Orientações para casa</b><br />{entry.homework}</p>}
            {entry.notes && <p><b>Observações pedagógicas</b><br />{entry.notes}</p>}
            {entry.revisionHistory.length > 0 && <details>
              <summary>Histórico de versões ({entry.revisionHistory.length})</summary>
              <ol>
                {entry.revisionHistory.map((revision) => <li key={revision.revision}>
                  <strong>Versão {revision.revision} · {revision.teacher} · {formatDateBR(revision.updatedAt.slice(0, 10))}</strong>
                  <p><b>Conteúdo ministrado</b><br />{revision.content}</p>
                  {revision.activities && <p><b>Atividades e estratégias</b><br />{revision.activities}</p>}
                  {revision.homework && <p><b>Orientações para casa</b><br />{revision.homework}</p>}
                  {revision.notes && <p><b>Observações pedagógicas</b><br />{revision.notes}</p>}
                </li>)}
              </ol>
            </details>}
            {isTeacher && entry.teacherId === teacher?.id && <button type="button" className={ui.smallButton} onClick={() => editLesson(entry)}>Editar registro</button>}
          </article>)}
        </div>}
      </section>
      {message && <p className={ui.liveNotice} role="status">{message}</p>}
      <p className={ui.muted}>Ambiente demonstrativo: os registros permanecem no armazenamento local deste navegador e não são enviados à escola nem publicados automaticamente no boletim.</p>
    </>
  );
}
