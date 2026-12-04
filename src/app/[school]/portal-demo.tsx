"use client";

import { useEffect, useMemo, useState } from "react";
import { DemoViewerSelect, useDemoViewerStudentId } from "./demo-viewer";
import type { SchoolEvent as DomainSchoolEvent, SchoolMaterial, SchoolNotice, SchoolTask, SchoolRole, SchoolOperationsData } from "@/lib/school-domain";
import { initialOperationsData, initialSchoolData } from "@/lib/school-demo-defaults.mjs";
import SchoolAcademicFinancePanel from "./school-academic-finance-panel";
import SchoolAttendancePanel from "./school-attendance-panel";
import SchoolLessonJournalDemo from "./portal/school-lesson-journal-demo";
import { SCHOOL_DEMO_STORAGE_KEY, ensureSchoolDemoStore, parseSchoolDemoStore, writeSchoolDemoSection } from "@/lib/school-demo-store.mjs";
import { getClassesAssignedToStaff, getStudentTaskSubmission, upsertTaskSubmission } from "@/lib/school-registry.mjs";
import styles from "./portal-demo.module.css";
import ui from "@/components/portal/ui.module.css";
import PortalShell, { type PortalNavItem } from "@/components/portal/portal-shell";
import StatusPill from "@/components/portal/status-pill";
import { Icon, type IconName } from "@/components/icon";
import { getPortalAreaByRole } from "@/lib/portal-areas";
import { SCHOOL_PROFILE } from "@/lib/school-profile";
import { buildClassTasksCsv, filterTasks, getDateInputValue, getNoticesForAudience, getTaskDueStatus, getUpcomingTasks, restorePortalDemoState } from "@/lib/portal-demo-state.mjs";

type Role = Extract<SchoolRole, "student" | "teacher">;
type Material = SchoolMaterial;
type Notice = SchoolNotice;
type Task = SchoolTask;
type SchoolEvent = DomainSchoolEvent;

const { notices: initialNotices, tasks: initialTasks, materials: initialMaterials, events: initialEvents } = initialSchoolData;




export default function PortalDemo({ role }: { role: Role }) {
  const isTeacher = role === "teacher";
  const [tab, setTab] = useState("inicio");
  const [selectedClass, setSelectedClass] = useState("3º ano · Turma A");
  const [notices, setNotices] = useState<Notice[]>(initialNotices as Notice[]);
  const [tasks, setTasks] = useState<Task[]>(initialTasks as Task[]);
  const [materials, setMaterials] = useState<Material[]>(initialMaterials as Material[]);
  const [events, setEvents] = useState<SchoolEvent[]>(initialEvents as SchoolEvent[]);
  const [operations, setOperations] = useState(initialOperationsData as SchoolOperationsData);
  const [query, setQuery] = useState("");
  const [taskStatusFilter, setTaskStatusFilter] = useState<"todos" | "pendentes" | "atrasadas" | "concluidas">("todos");
  const [noticeTitle, setNoticeTitle] = useState("");
  const [noticeBody, setNoticeBody] = useState("");
  const [noticeAudience, setNoticeAudience] = useState("3º ano · Turma A");
  const [taskTitle, setTaskTitle] = useState("");
  const [taskSubject, setTaskSubject] = useState("Língua Portuguesa");
  const [taskDue, setTaskDue] = useState("");
  const [materialTitle, setMaterialTitle] = useState("");
  const [materialSubject, setMaterialSubject] = useState("Língua Portuguesa");
  const [materialDescription, setMaterialDescription] = useState("");
  const [eventTitle, setEventTitle] = useState("");
  const [eventDate, setEventDate] = useState("");
  const [eventTime, setEventTime] = useState("09:00");
  const [eventAudience, setEventAudience] = useState("3º ano · Turma A");
  const [eventDescription, setEventDescription] = useState("");
  const [saved, setSaved] = useState(false);
  const [hydrated, setHydrated] = useState(false);
  const [selectedMaterial, setSelectedMaterial] = useState<string | null>(null);
  const [editingNoticeId, setEditingNoticeId] = useState<number | null>(null);
  const [editingTaskId, setEditingTaskId] = useState<number | null>(null);
  const [editingMaterialId, setEditingMaterialId] = useState<number | null>(null);
  const [editingEventId, setEditingEventId] = useState<number | null>(null);

  useEffect(() => {
    setTaskDue(getDateInputValue(7));
    setEventDate(getDateInputValue(3));
  }, []);

  const storageKey = SCHOOL_DEMO_STORAGE_KEY;
  const demoDefaults = initialSchoolData;

  useEffect(() => {
    setTaskDue(getDateInputValue(7));
    setEventDate(getDateInputValue(3));
  }, []);

  useEffect(() => {
    try {
      const snapshot = ensureSchoolDemoStore(localStorage, { school: demoDefaults, operations: initialOperationsData });
      const restored = restorePortalDemoState(JSON.stringify(snapshot.school), demoDefaults);
      setNotices(restored.notices as Notice[]);
      setTasks(restored.tasks as Task[]);
      setMaterials(restored.materials as Material[]);
      setEvents(restored.events as SchoolEvent[]);
      setOperations(snapshot.operations as SchoolOperationsData);
    } catch {
      setSaved(false);
    } finally {
      setHydrated(true);
    }
  }, []);

  useEffect(() => {
    function syncFromOtherTab(event: StorageEvent) {
      if (event.key !== storageKey) return;
      const snapshot = parseSchoolDemoStore(event.newValue);
      if (!snapshot) return;
      const restored = restorePortalDemoState(JSON.stringify(snapshot.school), demoDefaults);
      setNotices(restored.notices as Notice[]);
      setTasks(restored.tasks as Task[]);
      setMaterials(restored.materials as Material[]);
      setEvents(restored.events as SchoolEvent[]);
      setOperations(snapshot.operations as SchoolOperationsData);
    }
    window.addEventListener("storage", syncFromOtherTab);
    return () => window.removeEventListener("storage", syncFromOtherTab);
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    try {
      writeSchoolDemoSection(localStorage, "school", { notices, tasks, materials, events }, { school: demoDefaults, operations: initialOperationsData });
      setSaved(true);
    } catch { setSaved(false); }
  }, [notices, tasks, materials, events, hydrated]);

  const [viewerStudentId] = useDemoViewerStudentId();
  const linkedStudent = operations.students.find((student) => student.id === viewerStudentId);
  const studentClassName = linkedStudent?.className ?? "3º ano · Turma A";
  const teacherClasses = getClassesAssignedToStaff(operations.classes, operations.staff, 1);
  const studentTasks = useMemo(() => tasks
    .filter((task) => linkedStudent?.classId
      ? task.classId === linkedStudent.classId || (!task.classId && task.className === studentClassName)
      : task.className === studentClassName
    )
    .map((task) => {
      const submission = linkedStudent
        ? getStudentTaskSubmission(operations.taskSubmissions, task.id, linkedStudent.id)
        : null;
      return {
        ...task,
        done: submission?.status === "Entregue" || submission?.status === "Atrasada" || submission?.status === "Corrigida",
      };
    }), [tasks, studentClassName, operations.taskSubmissions, linkedStudent?.id]);
  const studentNotices = getNoticesForAudience(notices, studentClassName);
  const upcomingStudentTasks = getUpcomingTasks(studentTasks, studentClassName);
  const selectedClassId = operations.classes.find((item) => item.name === selectedClass)?.id;
  const selectedClassTasks = tasks.filter((task) => selectedClassId
    ? task.classId === selectedClassId || (!task.classId && task.className === selectedClass)
    : task.className === selectedClass
  );
  const selectedClassStudents = operations.students.filter((student) =>
    selectedClassId
      ? student.classId === selectedClassId || (!student.classId && student.className === selectedClass)
      : student.className === selectedClass
  );
  const selectedClassProgress = selectedClassStudents.map((student) => {
    const completed = selectedClassTasks.filter((task) => {
      const submission = getStudentTaskSubmission(operations.taskSubmissions, task.id, student.id);
      return submission && ["Entregue", "Atrasada", "Corrigida"].includes(submission.status);
    }).length;
    return {
      student,
      completed,
      total: selectedClassTasks.length,
      percentage: selectedClassTasks.length ? Math.round(completed / selectedClassTasks.length * 100) : 0,
    };
  });
  const teacherTaskViews = selectedClassTasks.map((task) => ({ ...task, done: false }));
  const expectedSubmissions = selectedClassTasks.length * selectedClassStudents.length;
  const completedSubmissions = operations.taskSubmissions.filter((submission) =>
    submission.className === selectedClass &&
    selectedClassTasks.some((task) => task.id === submission.taskId) &&
    ["Entregue", "Atrasada", "Corrigida"].includes(submission.status)
  ).length;
  const selectedClassSummary = {
    total: selectedClassTasks.length,
    completionRate: expectedSubmissions ? Math.round(completedSubmissions / expectedSubmissions * 100) : 0,
    overdue: selectedClassTasks.filter((task) => getTaskDueStatus({ ...task, done: false }) === "Atrasada").length,
  };
  const filteredTasks = useMemo(() => filterTasks(
    isTeacher ? teacherTaskViews : studentTasks,
    isTeacher ? selectedClass : studentClassName,
    query,
    taskStatusFilter,
  ), [tasks, teacherTaskViews, studentTasks, query, taskStatusFilter, isTeacher, selectedClass, studentClassName]);

  function patchOperations(patch: Partial<SchoolOperationsData>) {
    setOperations((current) => ({ ...current, ...patch }));
    try {
      writeSchoolDemoSection(localStorage, "operations", patch, { school: demoDefaults, operations: initialOperationsData });
    } catch {
      setSaved(false);
    }
  }

  function updateStudentSubmission(task: Task, completed: boolean) {
    if (!linkedStudent) {
      setSaved(false);
      return;
    }
    const classId = linkedStudent.classId ??
      operations.classes.find((schoolClass) => schoolClass.name === linkedStudent.className)?.id;
    if (!classId || !linkedStudent.className) {
      setSaved(false);
      return;
    }
    const date = getDateInputValue(0);
    const submission = upsertTaskSubmission(operations.taskSubmissions, {
      id: Date.now(),
      taskId: task.id,
      studentId: linkedStudent.id,
      classId,
      className: linkedStudent.className,
      status: completed ? (task.due && task.due < date ? "Atrasada" : "Entregue") : "Pendente",
      submittedAt: completed ? date : "",
      feedback: "",
    });
    patchOperations({ taskSubmissions: submission });
  }

  function addNotice(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!noticeTitle.trim() || !noticeBody.trim()) return;
    if (editingNoticeId !== null) {
      setNotices(current => current.map(item => item.id === editingNoticeId
        ? { ...item, title: noticeTitle.trim(), body: noticeBody.trim(), date: "Atualizado agora", audience: noticeAudience }
        : item));
      setEditingNoticeId(null);
    } else {
      setNotices(current => [{ id: Date.now(), title: noticeTitle.trim(), body: noticeBody.trim(), date: "Agora", audience: noticeAudience }, ...current]);
    }
    setNoticeTitle(""); setNoticeBody(""); setNoticeAudience("3º ano · Turma A"); setTab("comunicados");
  }
  function editNotice(item: Notice) {
    setEditingNoticeId(item.id);
    setNoticeTitle(item.title);
    setNoticeBody(item.body);
    setNoticeAudience(item.audience);
    setTab("publicar");
  }
  function cancelNoticeEdit() {
    setEditingNoticeId(null);
    setNoticeTitle("");
    setNoticeBody("");
    setNoticeAudience("3º ano · Turma A");
  }
  function formatDue(value: string) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
    return new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "short" }).format(new Date(value + "T12:00:00"));
  }
  function addTask(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!taskTitle.trim() || !taskDue) return;
    const schoolClass = operations.classes.find((item) => item.name === selectedClass && item.status === "Ativa");
    const subject = operations.subjects.find((item) => item.name === taskSubject && item.status !== "Inativa");
    if (!schoolClass || !subject) {
      setSaved(false);
      return;
    }
    if (editingTaskId !== null) {
      setTasks(current => current.map(item => item.id === editingTaskId
        ? { ...item, title: taskTitle.trim(), subject: subject.name, subjectId: subject.id, due: taskDue, classId: schoolClass.id, className: schoolClass.name, done: false }
        : item));
      setEditingTaskId(null);
    } else {
      setTasks(current => [{
        id: Date.now(), title: taskTitle.trim(), subject: subject.name, subjectId: subject.id,
        due: taskDue, done: false, classId: schoolClass.id, className: schoolClass.name,
      }, ...current]);
    }
    setTaskTitle(""); setTaskDue(getDateInputValue(7)); setTab("atividades");
  }
  function editTask(item: Task) {
    setEditingTaskId(item.id);
    setTaskTitle(item.title);
    setTaskSubject(item.subject);
    setTaskDue(item.due);
    setSelectedClass(item.className ?? "3º ano · Turma A");
    setTab("publicar");
  }
  function cancelTaskEdit() {
    setEditingTaskId(null);
    setTaskTitle("");
    setTaskDue(getDateInputValue(7));
  }
  function addMaterial(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!materialTitle.trim() || !materialDescription.trim()) return;
    const schoolClass = operations.classes.find((item) => item.name === selectedClass && item.status === "Ativa");
    const subject = operations.subjects.find((item) => item.name === materialSubject && item.status !== "Inativa");
    if (!schoolClass || !subject) {
      setSaved(false);
      return;
    }
    if (editingMaterialId !== null) {
      setMaterials(current => current.map(item => item.id === editingMaterialId
        ? { ...item, title: materialTitle.trim(), subject: subject.name, subjectId: subject.id, description: materialDescription.trim(), classId: schoolClass.id, className: schoolClass.name }
        : item));
      setEditingMaterialId(null);
    } else {
      setMaterials(current => [{
        id: Date.now(), title: materialTitle.trim(), subject: subject.name, subjectId: subject.id,
        description: materialDescription.trim(), classId: schoolClass.id, className: schoolClass.name,
      }, ...current]);
    }
    setMaterialTitle(""); setMaterialDescription(""); setTab("materiais");
  }
  function editMaterial(item: Material) {
    setEditingMaterialId(item.id);
    setMaterialTitle(item.title);
    setMaterialSubject(item.subject);
    setMaterialDescription(item.description);
    setSelectedClass(item.className);
    setTab("materiais");
  }
  function cancelMaterialEdit() {
    setEditingMaterialId(null);
    setMaterialTitle("");
    setMaterialDescription("");
  }
  function addEvent(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!eventTitle.trim() || !eventDescription.trim() || !eventDate || !eventTime) return;
    if (editingEventId !== null) {
      setEvents(current => current.map(item => item.id === editingEventId
        ? { ...item, title: eventTitle.trim(), date: eventDate, time: eventTime, audience: eventAudience, description: eventDescription.trim() }
        : item));
      setEditingEventId(null);
    } else {
      setEvents(current => [{ id: Date.now(), title: eventTitle.trim(), date: eventDate, time: eventTime, audience: eventAudience, description: eventDescription.trim() }, ...current]);
    }
    setEventTitle(""); setEventDate(getDateInputValue(3)); setEventTime("09:00"); setEventAudience("3º ano · Turma A"); setEventDescription(""); setTab("agenda");
  }
  function editEvent(item: SchoolEvent) {
    setEditingEventId(item.id);
    setEventTitle(item.title);
    setEventDate(item.date);
    setEventTime(item.time);
    setEventAudience(item.audience);
    setEventDescription(item.description);
    setTab("publicar");
  }
  function cancelEventEdit() {
    setEditingEventId(null);
    setEventTitle("");
    setEventDate(getDateInputValue(3));
    setEventTime("09:00");
    setEventAudience("3º ano · Turma A");
    setEventDescription("");
  }
  function exportClassTasks() {
    const csv = buildClassTasksCsv(tasks, selectedClass);
    if (!csv) return;

    const classSlug = selectedClass
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLocaleLowerCase("pt-BR")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "");
    const file = new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8" });
    const downloadUrl = URL.createObjectURL(file);
    const link = document.createElement("a");
    link.href = downloadUrl;
    link.download = `acompanhamento-${classSlug || "turma"}.csv`;
    link.hidden = true;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(downloadUrl), 0);
  }

  function resetDemo() {
    if (!window.confirm("Restaurar todos os comunicados, atividades, materiais e eventos de exemplo? As alterações locais desta demonstração serão perdidas.")) return;
    setNotices(initialNotices);
    setTasks(initialTasks);
    setMaterials(initialMaterials);
    setEvents(initialEvents);
    patchOperations({ taskSubmissions: [] });
    setEditingNoticeId(null);
    setEditingTaskId(null);
    setEditingMaterialId(null);
    setEditingEventId(null);
    setNoticeTitle("");
    setNoticeBody("");
    setNoticeAudience("3º ano · Turma A");
    setTaskTitle("");
    setTaskSubject("Língua Portuguesa");
    setTaskDue(getDateInputValue(7));
    setMaterialTitle("");
    setMaterialSubject("Língua Portuguesa");
    setMaterialDescription("");
    setEventTitle("");
    setEventDate(getDateInputValue(3));
    setEventTime("09:00");
    setEventAudience("3º ano · Turma A");
    setEventDescription("");
    setQuery("");
    setTaskStatusFilter("todos");
    setSelectedMaterial(null);
    try {
      writeSchoolDemoSection(localStorage, "school", { notices: initialNotices, tasks: initialTasks, materials: initialMaterials, events: initialEvents }, { school: demoDefaults, operations: initialOperationsData });
    } catch {
      setSaved(false);
    }
  }

  const tabs: [string, string, IconName][] = isTeacher
    ? [["inicio", "Visão geral", "home"], ["turmas", "Minhas turmas", "users"], ["acompanhamento", "Acompanhamento", "chart"], ["frequencia", "Frequência", "clipboard"], ["diario", "Diário de aula", "book"], ["atividades", "Atividades", "layers"], ["avaliacoes", "Avaliações e notas", "check"], ["comunicados", "Comunicados", "megaphone"], ["agenda", "Agenda escolar", "calendar"], ["materiais", "Materiais", "folder"], ["publicar", "Publicar conteúdo", "send"]]
    : [["inicio", "Início", "home"], ["frequencia", "Frequência", "clipboard"], ["conteudo", "Conteúdo das aulas", "book"], ["atividades", "Minhas atividades", "layers"], ["boletim", "Boletim", "report"], ["comunicados", "Comunicados", "megaphone"], ["calendario", "Calendário", "calendar"], ["materiais", "Materiais", "folder"]];
  const area = getPortalAreaByRole(role);
  const pendingCount = studentTasks.filter((t) => !t.done).length;
  const navItems: PortalNavItem[] = tabs.map(([id, label, icon]) => ({
    id, label, icon,
    badge: !isTeacher && id === "atividades" && pendingCount > 0 ? pendingCount : undefined,
  }));
  const activeLabel = tabs.find(([id]) => id === tab)?.[1] ?? area.name;
  const eventAudienceFilter = (audience: string) => isTeacher || audience === studentClassName || audience === "Todas as turmas";
  const todayKey = getDateInputValue(0);
  const upcomingEvents = events
    .filter((item) => eventAudienceFilter(item.audience) && /^\d{4}-\d{2}-\d{2}$/.test(item.date) && item.date >= todayKey)
    .slice()
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(0, 3);
  const title = isTeacher ? "Portal do Docente" : "Portal do Aluno";

  return (
    <PortalShell
      schoolSlug={SCHOOL_PROFILE.slug}
      area={area.slug}
      user={isTeacher
        ? { name: "Marina Costa", detail: "Docente · demonstração", initials: "MC" }
        : { name: linkedStudent?.name ?? "Estudante de demonstração", detail: studentClassName, initials: (linkedStudent?.name ?? "Estudante").split(" ").map((w) => w[0]).slice(0, 2).join("") }}
      nav={navItems}
      activeId={tab}
      onNavigate={setTab}
      title={tab === "inicio" ? (isTeacher ? "Olá, Marina" : `Olá, ${(linkedStudent?.name ?? "estudante").split(" ")[0]}`) : activeLabel}
      description={tab === "inicio" ? area.intro : undefined}
      demo
      footer={<><span role="status" aria-live="polite">Alterações guardadas neste navegador: {saved ? "sim" : hydrated ? "não" : "carregando..."}</span><button type="button" className={ui.smallButton} onClick={resetDemo}><Icon name="swap" size={15} /> Restaurar dados de exemplo</button></>}
    >
          {!isTeacher && <DemoViewerSelect students={operations.students} />}
          {tab === "inicio" && <>
            <div className={styles.stats}>
              {(isTeacher ? [[teacherClasses.length.toString(),"Turmas atribuídas"],[tasks.length.toString(),"Atividades"],[notices.length.toString(),"Comunicados"]] : [[studentTasks.filter(t=>!t.done).length.toString(),"Atividades pendentes"],[studentTasks.filter(t=>t.done).length.toString(),"Concluídas"],[studentNotices.length.toString(),"Comunicados"]]).map(([n,l])=><article className={styles.stat} key={l}><b>{n}</b><span>{l}</span></article>)}
            </div>
            <div className={styles.columns}><article className={styles.card}><div className={styles.cardHead}><h2>Comunicados recentes</h2><button onClick={()=>setTab("comunicados")}>Ver todos</button></div>{(isTeacher ? notices : studentNotices).slice(0,3).map(n=><div className={styles.listItem} key={n.id}><span className={styles.bullet}><Icon name="megaphone" size={16} /></span><div><b>{n.title}</b><p>{n.body}</p><small>{n.date}{isTeacher ? " · " + n.audience : ""}</small></div></div>)}</article><article className={styles.card}><div className={styles.cardHead}><h2>{isTeacher ? "Atalhos do docente" : "Atividades e prazos"}</h2></div>{isTeacher ? <><button className={styles.action} onClick={()=>setTab("publicar")}><Icon name="plus" size={18} /> Publicar comunicado ou atividade</button><button className={styles.action} onClick={()=>setTab("turmas")}><Icon name="users" size={18} /> Consultar minhas turmas</button></> : upcomingStudentTasks.length > 0 ? upcomingStudentTasks.map(t=><div className={styles.miniTask} key={t.id}><b>{t.title}</b><small>{t.subject} · {formatDue(t.due)} · {getTaskDueStatus(t)}</small></div>) : <p className={styles.empty}>Nenhuma atividade pendente no momento.</p>}</article></div>
            <article className={styles.card}><div className={styles.cardHead}><h2>Próximos eventos</h2><button type="button" onClick={()=>setTab(isTeacher ? "agenda" : "calendario")}>{isTeacher ? "Abrir agenda" : "Abrir calendário"}</button></div>{upcomingEvents.length > 0 ? <div className={styles.eventList}>{upcomingEvents.map((item)=><div className={styles.eventItem} key={item.id}><time dateTime={item.date}><b>{item.date.slice(8,10)}</b><small>{new Intl.DateTimeFormat("pt-BR",{month:"short"}).format(new Date(item.date+"T12:00:00")).replace(".","")}</small></time><div><strong>{item.title}</strong><span>{item.time} · {item.audience}</span></div></div>)}</div> : <p className={styles.empty}>Nenhum evento agendado a partir de hoje.</p>}</article>
          </>}

          {tab === "turmas" && isTeacher && <article className={styles.card}><h2>Minhas turmas</h2><p className={styles.muted}>Turmas e estudantes fictícios, usados somente para demonstrar a organização da área docente.</p><div className={styles.classGrid}>{teacherClasses.map((schoolClass,i)=><div className={styles.classCard} key={schoolClass.id}><span>{String(i+1).padStart(2,"0")}</span><b>{schoolClass.name}</b><small>{operations.students.filter((student)=>student.classId===schoolClass.id || (!student.classId&&student.className===schoolClass.name)).length} estudantes demonstrativos</small><button onClick={()=>{setSelectedClass(schoolClass.name);setTab("atividades")}}>Ver atividades →</button><button onClick={()=>{setSelectedClass(schoolClass.name);setTab("acompanhamento")}}>Acompanhar estudantes →</button></div>)}{teacherClasses.length===0&&<p className={styles.empty}>Nenhuma turma ativa foi atribuída a este perfil docente.</p>}</div></article>}

          {tab === "atividades" && <article className={styles.card}><div className={styles.cardHead}><div><h2>{isTeacher ? `Atividades · ${selectedClass}` : "Minhas atividades"}</h2><p className={styles.muted}>{isTeacher ? `${filteredTasks.filter(t=>getTaskDueStatus(t)==="Pendente").length} pendentes · ${filteredTasks.filter(t=>getTaskDueStatus(t)==="Atrasada").length} atrasadas · ${filteredTasks.filter(t=>getTaskDueStatus(t)==="Concluída").length} concluídas nesta turma demonstrativa` : "Consulte os prazos e atualize o andamento das suas atividades."}</p></div><div className={styles.activityFilters}><input aria-label="Buscar atividade" placeholder="Buscar atividade..." value={query} onChange={e=>setQuery(e.target.value)}/><select aria-label="Filtrar atividades por situação" value={taskStatusFilter} onChange={e=>{const value=e.target.value;if(value==="todos"||value==="pendentes"||value==="atrasadas"||value==="concluidas")setTaskStatusFilter(value);}}><option value="todos">Todas as situações</option><option value="pendentes">Pendentes</option><option value="atrasadas">Atrasadas</option>{!isTeacher&&<option value="concluidas">Concluídas</option>}</select>{isTeacher&&<select aria-label="Selecionar turma de atividades" value={selectedClass} onChange={e=>setSelectedClass(e.target.value)}>{teacherClasses.map((schoolClass)=><option key={schoolClass.id}>{schoolClass.name}</option>)}</select>}</div></div>{filteredTasks.map(t=><div className={styles.taskRow} key={t.id}><div><b>{t.title}</b><small>{t.subject} · Prazo: {formatDue(t.due)}</small></div><StatusPill status={getTaskDueStatus(t)} />{!isTeacher && <button aria-label={`${t.done?"Reabrir":"Marcar como feita"}: ${t.title}`} onClick={()=>updateStudentSubmission(t,!t.done)}>{t.done?"Reabrir":"Marcar como feita"}</button>}{isTeacher && <><button type="button" aria-label={`Editar atividade: ${t.title}`} onClick={()=>editTask(t)}>Editar</button><button aria-label={`Remover atividade: ${t.title}`} onClick={()=>{if(!window.confirm(`Excluir a atividade "${t.title}"?`))return;setTasks(current=>current.filter(x=>x.id!==t.id));patchOperations({taskSubmissions:operations.taskSubmissions.filter(submission=>submission.taskId!==t.id)});if(editingTaskId===t.id)cancelTaskEdit();}}>Remover atividade</button></>}</div>)}{filteredTasks.length===0&&<p className={styles.empty}>Nenhuma atividade encontrada.</p>}</article>}

          {tab === "acompanhamento" && isTeacher && <article className={styles.card}><div className={styles.cardHead}><div><h2>Acompanhamento da turma</h2><p className={styles.muted}>Indicadores e estudantes fictícios para demonstrar uma possível visão pedagógica.</p></div><select aria-label="Selecionar turma para acompanhamento" value={selectedClass} onChange={e=>setSelectedClass(e.target.value)}>{teacherClasses.map((schoolClass)=><option key={schoolClass.id}>{schoolClass.name}</option>)}</select></div><button type="button" className={styles.action} onClick={exportClassTasks} disabled={selectedClassSummary.total===0} aria-label={`Exportar relatório de atividades de ${selectedClass}`}>Baixar relatório de atividades (CSV)</button><div className={styles.progressSummary}><div><b>{selectedClassStudents.length}</b><span>Estudantes vinculados</span></div><div><b>{selectedClassSummary.completionRate}%</b><span>Atividades concluídas</span></div><div><b>{selectedClassSummary.overdue}</b><span>Atividades atrasadas</span></div></div><h3 className={styles.subheading}>Entregas por estudante</h3>{selectedClassProgress.map(({student,completed,total,percentage})=><div className={styles.studentRow} key={student.id}><div><b>{student.name}</b><small>{completed} de {total} atividade(s) entregues</small></div><div className={styles.progressTrack}><span style={{width:percentage+"%"}}/></div><strong>{percentage}%</strong><StatusPill status={total>0&&completed===total?"Em dia":completed>0?"Em andamento":"Sem entregas"} /></div>)}{selectedClassProgress.length===0&&<p className={styles.muted}>Nenhum estudante ativo vinculado a esta turma.</p>}<p className={styles.muted}>As entregas são registradas individualmente por estudante e atividade. Os dados deste ambiente continuam fictícios.</p></article>}

          {tab === "comunicados" && <article className={styles.card}><h2>Comunicados</h2>{(isTeacher ? notices : studentNotices).map(n=><div className={styles.notice} key={n.id}><div><b>{n.title}</b><small>{n.date}{isTeacher ? " · " + n.audience : ""}</small></div><p>{n.body}</p>{isTeacher && <><button type="button" aria-label={`Editar comunicado: ${n.title}`} onClick={()=>editNotice(n)}>Editar</button><button type="button" aria-label={`Remover comunicado: ${n.title}`} onClick={()=>{if(!window.confirm(`Excluir o comunicado "${n.title}"?`))return;setNotices(current=>current.filter(item=>item.id!==n.id));if(editingNoticeId===n.id)cancelNoticeEdit();}}>Remover comunicado</button></>}</div>)}{(isTeacher ? notices : studentNotices).length===0&&<p className={styles.empty}>{isTeacher ? "Nenhum comunicado publicado." : "Nenhum comunicado destinado a esta turma."}</p>}</article>}

          {tab === "agenda" && isTeacher && <article className={styles.card}><div className={styles.cardHead}><div><h2>Agenda escolar</h2><p className={styles.muted}>Eventos publicados para as turmas aparecem no calendário dos alunos.</p></div><button type="button" className={ui.smallButton} onClick={()=>setTab("publicar")}><Icon name="plus" size={15} /> Novo evento</button></div>{events.slice().sort((a,b)=>a.date.localeCompare(b.date)).map(item=><div className={styles.notice} key={item.id}><div><b>{item.title}</b><small>{new Date(item.date+"T12:00:00").toLocaleDateString("pt-BR")} · {item.time} · {item.audience}</small></div><p>{item.description}</p><button type="button" aria-label={`Editar evento: ${item.title}`} onClick={()=>editEvent(item)}>Editar</button><button aria-label={`Remover evento: ${item.title}`} onClick={()=>{if(!window.confirm(`Excluir o evento "${item.title}"?`))return;setEvents(current=>current.filter(e=>e.id!==item.id));if(editingEventId===item.id)cancelEventEdit();}}>Remover evento</button></div>)}{events.length===0&&<p className={styles.empty}>Nenhum evento publicado.</p>}</article>}

          {tab === "publicar" && isTeacher && <div className={styles.columns}><form className={styles.card} onSubmit={addNotice}><h2>{editingNoticeId !== null ? "Editar comunicado" : "Novo comunicado"}</h2><label>Título<input value={noticeTitle} onChange={e=>setNoticeTitle(e.target.value)} placeholder="Ex.: Reunião de responsáveis" required/></label><label>Mensagem<textarea value={noticeBody} onChange={e=>setNoticeBody(e.target.value)} placeholder="Escreva o comunicado demonstrativo..." required/></label><label>Público<select value={noticeAudience} onChange={e=>setNoticeAudience(e.target.value)}>{teacherClasses.map((schoolClass)=><option key={schoolClass.id}>{schoolClass.name}</option>)}<option>Todas as turmas</option></select></label>{editingNoticeId !== null && <button type="button" onClick={cancelNoticeEdit}>Cancelar edição</button>}<button className={styles.primary} type="submit">{editingNoticeId !== null ? "Salvar comunicado" : "Publicar comunicado"}</button></form><form className={styles.card} onSubmit={addTask}><h2>{editingTaskId !== null ? "Editar atividade" : "Nova atividade"}</h2><label>Nome da atividade<input value={taskTitle} onChange={e=>setTaskTitle(e.target.value)} placeholder="Ex.: Leitura da semana" required/></label><label>Prazo de entrega<input type="date" value={taskDue} onChange={e=>setTaskDue(e.target.value)} required/></label><label>Turma<select value={selectedClass} onChange={e=>setSelectedClass(e.target.value)}>{teacherClasses.map((schoolClass)=><option key={schoolClass.id}>{schoolClass.name}</option>)}</select></label><label>Componente<select value={taskSubject} onChange={e=>setTaskSubject(e.target.value)}>{operations.subjects.filter(subject=>subject.status!=="Inativa").map(subject=><option key={subject.id}>{subject.name}</option>)}</select></label>{editingTaskId !== null && <button type="button" onClick={cancelTaskEdit}>Cancelar edição</button>}<button className={styles.primary} type="submit">{editingTaskId !== null ? "Salvar atividade" : "Criar atividade"}</button></form><form className={styles.card} onSubmit={addEvent}><h2>{editingEventId !== null ? "Editar evento na agenda" : "Novo evento na agenda"}</h2><label>Nome do evento<input value={eventTitle} onChange={e=>setEventTitle(e.target.value)} placeholder="Ex.: Reunião de responsáveis" required/></label><label>Data<input type="date" value={eventDate} onChange={e=>setEventDate(e.target.value)} required/></label><label>Horário<input type="time" value={eventTime} onChange={e=>setEventTime(e.target.value)} required/></label><label>Público<select value={eventAudience} onChange={e=>setEventAudience(e.target.value)}>{teacherClasses.map((schoolClass)=><option key={schoolClass.id}>{schoolClass.name}</option>)}<option>Todas as turmas</option></select></label><label>Descrição<textarea value={eventDescription} onChange={e=>setEventDescription(e.target.value)} placeholder="Orientações sobre o evento..." required/></label>{editingEventId !== null && <button type="button" onClick={cancelEventEdit}>Cancelar edição</button>}<button className={styles.primary} type="submit">{editingEventId !== null ? "Salvar evento" : "Publicar evento"}</button></form></div>}

          {tab === "calendario" && !isTeacher && <article className={styles.card}><h2>Calendário da turma</h2><div className={styles.calendar}>{[...tasks.filter(t=>t.className===studentClassName && /^\d{4}-\d{2}-\d{2}$/.test(t.due)).map(t=>({id:"t"+t.id,date:t.due,title:t.title,detail:t.subject+" · Prazo de entrega"})),...events.filter(e=>e.audience===studentClassName||e.audience==="Todas as turmas").map(e=>({id:"e"+e.id,date:e.date,title:e.title,detail:e.time+" · "+e.description}))].sort((a,b)=>a.date.localeCompare(b.date)).map(item=><div key={item.id}><time dateTime={item.date}><b>{new Date(item.date+"T12:00:00").getDate().toString().padStart(2,"0")}</b><small>{new Intl.DateTimeFormat("pt-BR",{month:"short",year:"numeric"}).format(new Date(item.date+"T12:00:00"))}</small></time><span>{item.title}<small>{item.detail}</small></span></div>)}</div>{tasks.filter(t=>t.className===studentClassName&&/^\d{4}-\d{2}-\d{2}$/.test(t.due)).length+events.filter(e=>e.audience===studentClassName||e.audience==="Todas as turmas").length===0&&<p className={styles.empty}>Ainda não há datas cadastradas para esta turma.</p>}<p className={styles.muted}>O calendário reúne prazos de atividades e eventos publicados pelo docente.</p></article>}

          {tab === "materiais" && isTeacher && <div className={styles.columns}><article className={styles.card}><div className={styles.cardHead}><div><h2>Materiais publicados</h2><p className={styles.muted}>Conteúdos compartilhados com o Portal do Aluno.</p></div></div>{materials.filter(m=>selectedClassId ? m.classId===selectedClassId || (!m.classId&&m.className===selectedClass) : m.className===selectedClass).map(m=><div className={styles.notice} key={m.id}><div><b>{m.title}</b><small>{m.subject} · {m.className}</small></div><p>{m.description}</p><button type="button" aria-label={`Editar material: ${m.title}`} onClick={()=>editMaterial(m)}>Editar</button><button aria-label={`Remover material: ${m.title}`} onClick={()=>{if(!window.confirm(`Excluir o material "${m.title}"?`))return;setMaterials(current=>current.filter(x=>x.id!==m.id));if(editingMaterialId===m.id)cancelMaterialEdit();}}>Remover material</button></div>)}{materials.filter(m=>selectedClassId ? m.classId===selectedClassId || (!m.classId&&m.className===selectedClass) : m.className===selectedClass).length===0&&<p className={styles.empty}>Nenhum material publicado para esta turma.</p>}</article><form className={styles.card} onSubmit={addMaterial}><h2>{editingMaterialId !== null ? "Editar material de estudo" : "Novo material de estudo"}</h2><label>Título<input value={materialTitle} onChange={e=>setMaterialTitle(e.target.value)} placeholder="Ex.: Atividade de leitura" required/></label><label>Turma<select value={selectedClass} onChange={e=>setSelectedClass(e.target.value)}>{teacherClasses.map((schoolClass)=><option key={schoolClass.id}>{schoolClass.name}</option>)}</select></label><label>Componente<select value={materialSubject} onChange={e=>setMaterialSubject(e.target.value)}>{operations.subjects.filter(subject=>subject.status!=="Inativa").map(subject=><option key={subject.id}>{subject.name}</option>)}</select></label><label>Orientação e conteúdo<textarea value={materialDescription} onChange={e=>setMaterialDescription(e.target.value)} placeholder="Descreva o material para os alunos..." required/></label>{editingMaterialId !== null && <button type="button" onClick={cancelMaterialEdit}>Cancelar edição</button>}<button className={styles.primary} type="submit">{editingMaterialId !== null ? "Salvar material" : "Publicar material"}</button></form></div>}

          {tab === "materiais" && !isTeacher && <article className={styles.card}><h2>Materiais de estudo</h2>{materials.filter(m=>linkedStudent?.classId ? m.classId===linkedStudent.classId || (!m.classId&&m.className===studentClassName) : m.className===studentClassName).map(m=><div key={m.id}><div className={styles.material}><span className={styles.materialIcon}><Icon name="book" size={20} /></span><div><b>{m.title}</b><small>{m.subject} · Publicado no portal demonstrativo</small></div><button aria-label={`${selectedMaterial===String(m.id)?"Fechar":"Abrir"} material: ${m.title}`} aria-expanded={selectedMaterial===String(m.id)} onClick={()=>setSelectedMaterial(selectedMaterial===String(m.id)?null:String(m.id))}>{selectedMaterial===String(m.id)?"Fechar":"Abrir material"}</button></div>{selectedMaterial===String(m.id)&&<div className={styles.materialPreview}><b>{m.title}</b><p>{m.description}</p><p>Conteúdo demonstrativo publicado pela área docente.</p></div>}</div>)}{materials.filter(m=>linkedStudent?.classId ? m.classId===linkedStudent.classId || (!m.classId&&m.className===studentClassName) : m.className===studentClassName).length===0&&<p className={styles.empty}>Nenhum material publicado para esta turma demonstrativa.</p>}</article>}

          {tab === "frequencia" && <SchoolAttendancePanel role={role} data={operations} onPatch={patchOperations} />}
          {tab === "diario" && isTeacher && <SchoolLessonJournalDemo role={role} data={operations} onPatch={patchOperations} />}
          {tab === "conteudo" && !isTeacher && <SchoolLessonJournalDemo role={role} data={operations} onPatch={patchOperations} />}
          {tab === "avaliacoes" && isTeacher && <SchoolAcademicFinancePanel module="avaliacoes" role={role} data={operations} onPatch={patchOperations} />}
          {tab === "boletim" && !isTeacher && <SchoolAcademicFinancePanel module="boletim" role={role} data={operations} onPatch={patchOperations} />}

    </PortalShell>
  );
}
