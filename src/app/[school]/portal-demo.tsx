"use client";

import { useEffect, useMemo, useState } from "react";
import styles from "./portal-demo.module.css";
import { buildClassTasksCsv, filterTasks, getClassTaskSummary, getDateInputValue, getNoticesForAudience, getTaskDueStatus, getUpcomingTasks, restorePortalDemoState, serializePortalDemoState, toggleTaskCompletion } from "@/lib/portal-demo-state.mjs";

type Role = "aluno" | "docente";
type Material = { id: number; title: string; subject: string; description: string; className: string };
type Notice = { id: number; title: string; body: string; date: string; audience: string };
type Task = { id: number; title: string; subject: string; due: string; done: boolean; className?: string };
type SchoolEvent = { id: number; title: string; date: string; time: string; audience: string; description: string };

const initialNotices: Notice[] = [
  { id: 1, title: "Bem-vindos ao portal demonstrativo", body: "Este espaço apresenta como a escola poderá compartilhar informações com as famílias.", date: "Hoje", audience: "Todas as turmas" },
  { id: 2, title: "Projeto de leitura", body: "Exemplo de comunicado: acompanhe as atividades de leitura da turma nesta área.", date: "Ontem", audience: "3º ano · Turma A" },
];
const initialMaterials: Material[] = [
  { id: 1, title: "Caderno de leitura", subject: "Língua Portuguesa", description: "Leia o texto escolhido em sala e registre três ideias principais.", className: "3º ano · Turma A" },
  { id: 2, title: "Desafios com números", subject: "Matemática", description: "Pratique adição e subtração usando situações do cotidiano.", className: "3º ano · Turma A" },
  { id: 3, title: "Pequenos exploradores", subject: "Ciências", description: "Observe uma planta e descreva o que ela precisa para crescer.", className: "3º ano · Turma A" },
];
const initialEvents: SchoolEvent[] = [
  { id: 1, title: "Roda de leitura", date: "2026-12-08", time: "09:00", audience: "3º ano · Turma A", description: "Momento de leitura compartilhada na sala." },
  { id: 2, title: "Encontro de encerramento", date: "2026-12-19", time: "10:00", audience: "Todas as turmas", description: "Atividade coletiva demonstrativa de encerramento." },
];
const initialTasks: Task[] = [
  { id: 1, title: "Leitura e interpretação", subject: "Língua Portuguesa", due: "2026-12-12", done: false, className: "3º ano · Turma A" },
  { id: 2, title: "Desafios de matemática", subject: "Matemática", due: "2026-12-15", done: false, className: "4º ano · Turma A" },
  { id: 3, title: "Conhecendo a natureza", subject: "Ciências", due: "2026-12-18", done: true, className: "5º ano · Turma B" },
];



export default function PortalDemo({ role }: { role: Role }) {
  const isTeacher = role === "docente";
  const [tab, setTab] = useState("inicio");
  const [selectedClass, setSelectedClass] = useState("3º ano · Turma A");
  const [notices, setNotices] = useState(initialNotices);
  const [tasks, setTasks] = useState(initialTasks);
  const [materials, setMaterials] = useState(initialMaterials);
  const [events, setEvents] = useState(initialEvents);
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

  const storageKey = "pincelmagico-portal-demo-v1";
  const demoDefaults = {
    notices: initialNotices,
    tasks: initialTasks,
    materials: initialMaterials,
    events: initialEvents,
  };

  useEffect(() => {
    setTaskDue(getDateInputValue(7));
    setEventDate(getDateInputValue(3));
  }, []);

  useEffect(() => {
    try {
      const restored = restorePortalDemoState(localStorage.getItem(storageKey), demoDefaults);
      setNotices(restored.notices as Notice[]);
      setTasks(restored.tasks as Task[]);
      setMaterials(restored.materials as Material[]);
      setEvents(restored.events as SchoolEvent[]);
    } catch {
      setSaved(false);
    } finally {
      setHydrated(true);
    }
  }, []);

  useEffect(() => {
    function syncFromOtherTab(event: StorageEvent) {
      if (event.key !== storageKey) return;
      const restored = restorePortalDemoState(event.newValue, demoDefaults);
      setNotices(restored.notices as Notice[]);
      setTasks(restored.tasks as Task[]);
      setMaterials(restored.materials as Material[]);
      setEvents(restored.events as SchoolEvent[]);
    }
    window.addEventListener("storage", syncFromOtherTab);
    return () => window.removeEventListener("storage", syncFromOtherTab);
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    try {
      localStorage.setItem(storageKey, serializePortalDemoState({ notices, tasks, materials, events }));
      setSaved(true);
    } catch { setSaved(false); }
  }, [notices, tasks, materials, events, hydrated]);

  const studentTasks = tasks.filter(task => task.className === "3º ano · Turma A");
  const studentNotices = getNoticesForAudience(notices, "3º ano · Turma A");
  const upcomingStudentTasks = getUpcomingTasks(studentTasks, "3º ano · Turma A");
  const selectedClassSummary = getClassTaskSummary(tasks, selectedClass);
  const filteredTasks = useMemo(() => filterTasks(
    tasks,
    isTeacher ? selectedClass : "3º ano · Turma A",
    query,
    taskStatusFilter,
  ), [tasks, query, taskStatusFilter, isTeacher, selectedClass]);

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
    if (editingTaskId !== null) {
      setTasks(current => current.map(item => item.id === editingTaskId
        ? { ...item, title: taskTitle.trim(), subject: taskSubject, due: taskDue, className: selectedClass }
        : item));
      setEditingTaskId(null);
    } else {
      setTasks(current => [{ id: Date.now(), title: taskTitle.trim(), subject: taskSubject, due: taskDue, done: false, className: selectedClass }, ...current]);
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
    if (editingMaterialId !== null) {
      setMaterials(current => current.map(item => item.id === editingMaterialId
        ? { ...item, title: materialTitle.trim(), subject: materialSubject, description: materialDescription.trim(), className: selectedClass }
        : item));
      setEditingMaterialId(null);
    } else {
      setMaterials(current => [{ id: Date.now(), title: materialTitle.trim(), subject: materialSubject, description: materialDescription.trim(), className: selectedClass }, ...current]);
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
      .replace(/\\p{Diacritic}/gu, "")
      .toLocaleLowerCase("pt-BR")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "");
    const file = new Blob(["\\uFEFF", csv], { type: "text/csv;charset=utf-8" });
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
      localStorage.removeItem("pincelmagico-portal-demo-v1");
    } catch {
      setSaved(false);
    }
  }

  const tabs = isTeacher
    ? [["inicio", "Visão geral"], ["turmas", "Minhas turmas"], ["acompanhamento", "Acompanhamento"], ["atividades", "Atividades"], ["comunicados", "Comunicados"], ["agenda", "Agenda escolar"], ["materiais", "Materiais"], ["publicar", "Publicar conteúdo"]]
    : [["inicio", "Início"], ["atividades", "Minhas atividades"], ["comunicados", "Comunicados"], ["calendario", "Calendário"], ["materiais", "Materiais"]];
  const title = isTeacher ? "Portal do Docente" : "Portal do Aluno";

  return (
    <main className={styles.shell}>
      <a className="skip-link" href="#portal-conteudo">Pular para o conteúdo principal</a>
      <div className={styles.demoBar}><strong>AMBIENTE DE DEMONSTRAÇÃO</strong><span>Conteúdo fictício para apresentação. Não representa registros oficiais da escola.</span></div>
      <header className={styles.header}>
        <a className={styles.brand} href="/pincelmagico"><span className={styles.logo}>PM</span><span><b>Centro Educacional</b><strong>Pincel Mágico</strong></span></a>
        <div className={styles.headerRight}><span className={styles.role}>{isTeacher ? "Área do docente" : "Área do aluno"}</span><a href="/pincelmagico/portal/aluno">Aluno</a><a href="/pincelmagico/portal/docente">Docente</a><a href="/pincelmagico">Site institucional</a></div>
      </header>
      <div className={styles.layout}>
        <aside className={styles.sidebar}>
          <div className={styles.profile}><div className={styles.avatar}>{isTeacher ? "MP" : "AS"}</div><div><b>{isTeacher ? "Mariana Professora" : "Ana Souza"}</b><small>{isTeacher ? "Docente demonstrativa" : "Aluna demonstrativa · 3º ano"}</small></div></div>
          <nav aria-label="Menu do portal">{tabs.map(([id, label]) => <button key={id} type="button" aria-current={tab === id ? "page" : undefined} className={tab === id ? styles.active : ""} onClick={() => setTab(id)}>{label}</button>)}</nav>
          <div className={styles.sideNote}>Prévia navegável<br/>Dados locais neste navegador</div>
        </aside>
        <section className={styles.content} id="portal-conteudo" tabIndex={-1}>
          <div className={styles.welcome}><div><span className={styles.eyebrow}>CENTRO EDUCACIONAL PINCEL MÁGICO</span><h1>{title}</h1><p>{isTeacher ? "Organize sua rotina e acompanhe as atividades da turma." : "Acompanhe seus conteúdos, atividades e avisos da escola."}</p></div><div className={styles.dateCard}><span>{new Intl.DateTimeFormat("pt-BR", { weekday: "long" }).format(new Date()).toLocaleUpperCase("pt-BR")}</span><b>{new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "long" }).format(new Date()).toLocaleUpperCase("pt-BR")}</b><small>Agenda da demonstração</small></div></div>
          <div className={styles.noticeStrip}><span>i</span><p>Esta é uma demonstração de interface. Nomes, turmas, datas, comunicados e atividades são exemplos fictícios.</p></div>

          {tab === "inicio" && <>
            <div className={styles.stats}>
              {(isTeacher ? [["3","Turmas de exemplo"],[tasks.length.toString(),"Atividades"],[notices.length.toString(),"Comunicados"]] : [[studentTasks.filter(t=>!t.done).length.toString(),"Atividades pendentes"],[studentTasks.filter(t=>t.done).length.toString(),"Concluídas"],[studentNotices.length.toString(),"Comunicados"]]).map(([n,l])=><article className={styles.stat} key={l}><b>{n}</b><span>{l}</span></article>)}
            </div>
            <div className={styles.columns}><article className={styles.card}><div className={styles.cardHead}><h2>Comunicados recentes</h2><button onClick={()=>setTab("comunicados")}>Ver todos</button></div>{(isTeacher ? notices : studentNotices).slice(0,3).map(n=><div className={styles.listItem} key={n.id}><span className={styles.bullet}>✦</span><div><b>{n.title}</b><p>{n.body}</p><small>{n.date}{isTeacher ? " · " + n.audience : ""}</small></div></div>)}</article><article className={styles.card}><div className={styles.cardHead}><h2>{isTeacher ? "Atalhos do docente" : "Atividades e prazos"}</h2></div>{isTeacher ? <><button className={styles.action} onClick={()=>setTab("publicar")}>＋ Publicar comunicado ou atividade</button><button className={styles.action} onClick={()=>setTab("turmas")}>▦ Consultar minhas turmas</button></> : upcomingStudentTasks.length > 0 ? upcomingStudentTasks.map(t=><div className={styles.miniTask} key={t.id}><b>{t.title}</b><small>{t.subject} · {formatDue(t.due)} · {getTaskDueStatus(t)}</small></div>) : <p className={styles.empty}>Nenhuma atividade pendente no momento.</p>}</article></div>
          </>}

          {tab === "turmas" && isTeacher && <article className={styles.card}><h2>Minhas turmas</h2><p className={styles.muted}>Turmas e estudantes fictícios, usados somente para demonstrar a organização da área docente.</p><div className={styles.classGrid}>{["3º ano · Turma A","4º ano · Turma A","5º ano · Turma B"].map((c,i)=><div className={styles.classCard} key={c}><span>0{i+1}</span><b>{c}</b><small>{[18,21,16][i]} estudantes demonstrativos</small><button onClick={()=>{setSelectedClass(c);setTab("atividades")}}>Ver atividades →</button><button onClick={()=>{setSelectedClass(c);setTab("acompanhamento")}}>Acompanhar estudantes →</button></div>)}</div></article>}

          {tab === "atividades" && <article className={styles.card}><div className={styles.cardHead}><div><h2>{isTeacher ? `Atividades · ${selectedClass}` : "Minhas atividades"}</h2><p className={styles.muted}>{isTeacher ? `${filteredTasks.filter(t=>getTaskDueStatus(t)==="Pendente").length} pendentes · ${filteredTasks.filter(t=>getTaskDueStatus(t)==="Atrasada").length} atrasadas · ${filteredTasks.filter(t=>getTaskDueStatus(t)==="Concluída").length} concluídas nesta turma demonstrativa` : "Consulte os prazos e atualize o andamento das suas atividades."}</p></div><div className={styles.activityFilters}><input aria-label="Buscar atividade" placeholder="Buscar atividade..." value={query} onChange={e=>setQuery(e.target.value)}/><select aria-label="Filtrar atividades por situação" value={taskStatusFilter} onChange={e=>{const value=e.target.value;if(value==="todos"||value==="pendentes"||value==="atrasadas"||value==="concluidas")setTaskStatusFilter(value);}}><option value="todos">Todas as situações</option><option value="pendentes">Pendentes</option><option value="atrasadas">Atrasadas</option><option value="concluidas">Concluídas</option></select>{isTeacher&&<select aria-label="Selecionar turma de atividades" value={selectedClass} onChange={e=>setSelectedClass(e.target.value)}><option>3º ano · Turma A</option><option>4º ano · Turma A</option><option>5º ano · Turma B</option></select>}</div></div>{filteredTasks.map(t=><div className={styles.taskRow} key={t.id}><div><b>{t.title}</b><small>{t.subject} · Prazo: {formatDue(t.due)}</small></div><span className={getTaskDueStatus(t)==="Concluída"?styles.done:getTaskDueStatus(t)==="Atrasada"?styles.overdue:styles.pending}>{getTaskDueStatus(t)}</span>{!isTeacher && <button aria-label={`${t.done?"Reabrir":"Marcar como feita"}: ${t.title}`} onClick={()=>setTasks(current=>toggleTaskCompletion(current,t.id))}>{t.done?"Reabrir":"Marcar como feita"}</button>}{isTeacher && <><button type="button" aria-label={`Editar atividade: ${t.title}`} onClick={()=>editTask(t)}>Editar</button><button aria-label={`Remover atividade: ${t.title}`} onClick={()=>{if(!window.confirm(`Excluir a atividade "${t.title}"?`))return;setTasks(current=>current.filter(x=>x.id!==t.id));if(editingTaskId===t.id)cancelTaskEdit();}}>Remover atividade</button></>}</div>)}{filteredTasks.length===0&&<p className={styles.empty}>Nenhuma atividade encontrada.</p>}</article>}

          {tab === "acompanhamento" && isTeacher && <article className={styles.card}><div className={styles.cardHead}><div><h2>Acompanhamento da turma</h2><p className={styles.muted}>Indicadores e estudantes fictícios para demonstrar uma possível visão pedagógica.</p></div><select aria-label="Selecionar turma para acompanhamento" value={selectedClass} onChange={e=>setSelectedClass(e.target.value)}><option>3º ano · Turma A</option><option>4º ano · Turma A</option><option>5º ano · Turma B</option></select></div><button type="button" className={styles.action} onClick={exportClassTasks} disabled={selectedClassSummary.total===0} aria-label={`Exportar relatório de atividades de ${selectedClass}`}>Baixar relatório de atividades (CSV)</button><div className={styles.progressSummary}><div><b>{selectedClass==="3º ano · Turma A"?"18":selectedClass==="4º ano · Turma A"?"21":"16"}</b><span>Estudantes demonstrativos</span></div><div><b>{selectedClassSummary.completionRate}%</b><span>Atividades concluídas</span></div><div><b>{selectedClassSummary.overdue}</b><span>Atividades atrasadas</span></div></div><h3 className={styles.subheading}>Estudantes — acompanhamento demonstrativo</h3>{selectedClass==="3º ano · Turma A"?<div className={styles.studentRow}><div><b>Ana Souza</b><small>Perfil demonstrativo conectado ao Portal do Aluno</small></div><div className={styles.progressTrack}><span style={{width:(studentTasks.length?Math.round(studentTasks.filter(t=>t.done).length/studentTasks.length*100):0)+"%"}}/></div><strong>{studentTasks.length?Math.round(studentTasks.filter(t=>t.done).length/studentTasks.length*100):0}%</strong><span className={studentTasks.length>0&&studentTasks.every(t=>t.done)?styles.done:styles.progressStatus}>{studentTasks.length>0&&studentTasks.every(t=>t.done)?"Em dia":"Em andamento"}</span></div>:<p className={styles.muted}>Os estudantes desta turma são apenas exemplos estáticos. O acompanhamento individual conectado será demonstrado pela turma 3º ano · Turma A.</p>}<p className={styles.muted}>O progresso de Ana Souza é calculado a partir das atividades desta turma marcadas como concluídas no Portal do Aluno. Todos os dados são fictícios.</p></article>}

          {tab === "comunicados" && <article className={styles.card}><h2>Comunicados</h2>{(isTeacher ? notices : studentNotices).map(n=><div className={styles.notice} key={n.id}><div><b>{n.title}</b><small>{n.date}{isTeacher ? " · " + n.audience : ""}</small></div><p>{n.body}</p>{isTeacher && <><button type="button" aria-label={`Editar comunicado: ${n.title}`} onClick={()=>editNotice(n)}>Editar</button><button type="button" aria-label={`Remover comunicado: ${n.title}`} onClick={()=>{if(!window.confirm(`Excluir o comunicado "${n.title}"?`))return;setNotices(current=>current.filter(item=>item.id!==n.id));if(editingNoticeId===n.id)cancelNoticeEdit();}}>Remover comunicado</button></>}</div>)}{(isTeacher ? notices : studentNotices).length===0&&<p className={styles.empty}>{isTeacher ? "Nenhum comunicado publicado." : "Nenhum comunicado destinado a esta turma."}</p>}</article>}

          {tab === "agenda" && isTeacher && <article className={styles.card}><div className={styles.cardHead}><div><h2>Agenda escolar</h2><p className={styles.muted}>Eventos publicados para as turmas aparecem no calendário dos alunos.</p></div><button onClick={()=>setTab("publicar")}>＋ Novo evento</button></div>{events.slice().sort((a,b)=>a.date.localeCompare(b.date)).map(item=><div className={styles.notice} key={item.id}><div><b>{item.title}</b><small>{new Date(item.date+"T12:00:00").toLocaleDateString("pt-BR")} · {item.time} · {item.audience}</small></div><p>{item.description}</p><button type="button" aria-label={`Editar evento: ${item.title}`} onClick={()=>editEvent(item)}>Editar</button><button aria-label={`Remover evento: ${item.title}`} onClick={()=>{if(!window.confirm(`Excluir o evento "${item.title}"?`))return;setEvents(current=>current.filter(e=>e.id!==item.id));if(editingEventId===item.id)cancelEventEdit();}}>Remover evento</button></div>)}{events.length===0&&<p className={styles.empty}>Nenhum evento publicado.</p>}</article>}

          {tab === "publicar" && isTeacher && <div className={styles.columns}><form className={styles.card} onSubmit={addNotice}><h2>{editingNoticeId !== null ? "Editar comunicado" : "Novo comunicado"}</h2><label>Título<input value={noticeTitle} onChange={e=>setNoticeTitle(e.target.value)} placeholder="Ex.: Reunião de responsáveis" required/></label><label>Mensagem<textarea value={noticeBody} onChange={e=>setNoticeBody(e.target.value)} placeholder="Escreva o comunicado demonstrativo..." required/></label><label>Público<select value={noticeAudience} onChange={e=>setNoticeAudience(e.target.value)}><option>3º ano · Turma A</option><option>4º ano · Turma A</option><option>5º ano · Turma B</option><option>Todas as turmas</option></select></label>{editingNoticeId !== null && <button type="button" onClick={cancelNoticeEdit}>Cancelar edição</button>}<button className={styles.primary} type="submit">{editingNoticeId !== null ? "Salvar comunicado" : "Publicar comunicado"}</button></form><form className={styles.card} onSubmit={addTask}><h2>{editingTaskId !== null ? "Editar atividade" : "Nova atividade"}</h2><label>Nome da atividade<input value={taskTitle} onChange={e=>setTaskTitle(e.target.value)} placeholder="Ex.: Leitura da semana" required/></label><label>Prazo de entrega<input type="date" value={taskDue} onChange={e=>setTaskDue(e.target.value)} required/></label><label>Turma<select value={selectedClass} onChange={e=>setSelectedClass(e.target.value)}><option>3º ano · Turma A</option><option>4º ano · Turma A</option><option>5º ano · Turma B</option></select></label><label>Componente<select value={taskSubject} onChange={e=>setTaskSubject(e.target.value)}><option>Língua Portuguesa</option><option>Matemática</option><option>Ciências</option><option>História</option><option>Geografia</option></select></label>{editingTaskId !== null && <button type="button" onClick={cancelTaskEdit}>Cancelar edição</button>}<button className={styles.primary} type="submit">{editingTaskId !== null ? "Salvar atividade" : "Criar atividade"}</button></form><form className={styles.card} onSubmit={addEvent}><h2>{editingEventId !== null ? "Editar evento na agenda" : "Novo evento na agenda"}</h2><label>Nome do evento<input value={eventTitle} onChange={e=>setEventTitle(e.target.value)} placeholder="Ex.: Reunião de responsáveis" required/></label><label>Data<input type="date" value={eventDate} onChange={e=>setEventDate(e.target.value)} required/></label><label>Horário<input type="time" value={eventTime} onChange={e=>setEventTime(e.target.value)} required/></label><label>Público<select value={eventAudience} onChange={e=>setEventAudience(e.target.value)}><option>3º ano · Turma A</option><option>4º ano · Turma A</option><option>5º ano · Turma B</option><option>Todas as turmas</option></select></label><label>Descrição<textarea value={eventDescription} onChange={e=>setEventDescription(e.target.value)} placeholder="Orientações sobre o evento..." required/></label>{editingEventId !== null && <button type="button" onClick={cancelEventEdit}>Cancelar edição</button>}<button className={styles.primary} type="submit">{editingEventId !== null ? "Salvar evento" : "Publicar evento"}</button></form></div>}

          {tab === "calendario" && !isTeacher && <article className={styles.card}><h2>Calendário da turma</h2><div className={styles.calendar}>{[...tasks.filter(t=>t.className==="3º ano · Turma A" && /^\d{4}-\d{2}-\d{2}$/.test(t.due)).map(t=>({id:"t"+t.id,date:t.due,title:t.title,detail:t.subject+" · Prazo de entrega"})),...events.filter(e=>e.audience==="3º ano · Turma A"||e.audience==="Todas as turmas").map(e=>({id:"e"+e.id,date:e.date,title:e.title,detail:e.time+" · "+e.description}))].sort((a,b)=>a.date.localeCompare(b.date)).map(item=><div key={item.id}><time dateTime={item.date}><b>{new Date(item.date+"T12:00:00").getDate().toString().padStart(2,"0")}</b><small>{new Intl.DateTimeFormat("pt-BR",{month:"short",year:"numeric"}).format(new Date(item.date+"T12:00:00"))}</small></time><span>{item.title}<small>{item.detail}</small></span></div>)}</div>{tasks.filter(t=>t.className==="3º ano · Turma A"&&/^\d{4}-\d{2}-\d{2}$/.test(t.due)).length+events.filter(e=>e.audience==="3º ano · Turma A"||e.audience==="Todas as turmas").length===0&&<p className={styles.empty}>Ainda não há datas cadastradas para esta turma.</p>}<p className={styles.muted}>O calendário reúne prazos de atividades e eventos publicados pelo docente.</p></article>}

          {tab === "materiais" && isTeacher && <div className={styles.columns}><article className={styles.card}><div className={styles.cardHead}><div><h2>Materiais publicados</h2><p className={styles.muted}>Conteúdos compartilhados com o Portal do Aluno.</p></div></div>{materials.filter(m=>m.className===selectedClass).map(m=><div className={styles.notice} key={m.id}><div><b>{m.title}</b><small>{m.subject} · {m.className}</small></div><p>{m.description}</p><button type="button" aria-label={`Editar material: ${m.title}`} onClick={()=>editMaterial(m)}>Editar</button><button aria-label={`Remover material: ${m.title}`} onClick={()=>{if(!window.confirm(`Excluir o material "${m.title}"?`))return;setMaterials(current=>current.filter(x=>x.id!==m.id));if(editingMaterialId===m.id)cancelMaterialEdit();}}>Remover material</button></div>)}{materials.filter(m=>m.className===selectedClass).length===0&&<p className={styles.empty}>Nenhum material publicado para esta turma.</p>}</article><form className={styles.card} onSubmit={addMaterial}><h2>{editingMaterialId !== null ? "Editar material de estudo" : "Novo material de estudo"}</h2><label>Título<input value={materialTitle} onChange={e=>setMaterialTitle(e.target.value)} placeholder="Ex.: Atividade de leitura" required/></label><label>Turma<select value={selectedClass} onChange={e=>setSelectedClass(e.target.value)}><option>3º ano · Turma A</option><option>4º ano · Turma A</option><option>5º ano · Turma B</option></select></label><label>Componente<select value={materialSubject} onChange={e=>setMaterialSubject(e.target.value)}><option>Língua Portuguesa</option><option>Matemática</option><option>Ciências</option><option>História</option><option>Geografia</option></select></label><label>Orientação e conteúdo<textarea value={materialDescription} onChange={e=>setMaterialDescription(e.target.value)} placeholder="Descreva o material para os alunos..." required/></label>{editingMaterialId !== null && <button type="button" onClick={cancelMaterialEdit}>Cancelar edição</button>}<button className={styles.primary} type="submit">{editingMaterialId !== null ? "Salvar material" : "Publicar material"}</button></form></div>}

          {tab === "materiais" && !isTeacher && <article className={styles.card}><h2>Materiais de estudo</h2>{materials.filter(m=>m.className==="3º ano · Turma A").map(m=><div key={m.id}><div className={styles.material}><span>📘</span><div><b>{m.title}</b><small>{m.subject} · Publicado no portal demonstrativo</small></div><button aria-label={`${selectedMaterial===String(m.id)?"Fechar":"Abrir"} material: ${m.title}`} aria-expanded={selectedMaterial===String(m.id)} onClick={()=>setSelectedMaterial(selectedMaterial===String(m.id)?null:String(m.id))}>{selectedMaterial===String(m.id)?"Fechar":"Abrir material"}</button></div>{selectedMaterial===String(m.id)&&<div className={styles.materialPreview}><b>{m.title}</b><p>{m.description}</p><p>Conteúdo demonstrativo publicado pela área docente.</p></div>}</div>)}{materials.filter(m=>m.className==="3º ano · Turma A").length===0&&<p className={styles.empty}>Nenhum material publicado para esta turma demonstrativa.</p>}</article>}

          <footer className={styles.footer}><span role="status" aria-live="polite">Protótipo funcional · alterações guardadas neste navegador: {saved ? "sim" : hydrated ? "não" : "carregando..."}</span><button onClick={resetDemo}>Restaurar dados de exemplo</button></footer>
        </section>
      </div>
    </main>
  );
}
