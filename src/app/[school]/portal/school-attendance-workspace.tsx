"use client";

import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import styles from "./school-attendance-workspace.module.css";

type AttendanceStatus = "present" | "absent" | "excused_absence" | "late";
type DraftStatus = AttendanceStatus | "";

type ClassOption = {
  id: string;
  name: string;
  section: string;
  shift: string;
  room: string | null;
  academicYearId: string;
  academicYearLabel: string;
  educationStageId: string;
  educationStageName: string;
};

type Workspace = {
  classInfo: ClassOption;
  academicTerms: { id: string; label: string; termType: string; startsOn: string; endsOn: string }[];
  subjects: { id: string; subjectId: string; name: string; teacherStaffId: string | null; weeklyMinutes: number | null }[];
  staff: { id: string; jobTitle: string; employeeCode: string | null; assignmentRole: string }[];
  roster: { studentId: string; fullName: string; registrationNumber: string | null; placementStartsOn: string; placementEndsOn: string | null }[];
  sessions: {
    id: string;
    classSubjectId: string;
    teacherStaffId: string;
    academicTermId: string;
    startsAt: string;
    endsAt: string;
    status: string;
    records: {
      studentId: string;
      status: AttendanceStatus;
      minutesPresent: number;
      justification: string | null;
      correctedAt: string | null;
      correctionReason: string | null;
    }[];
  }[];
};

type Draft = {
  status: DraftStatus;
  minutesPresent: number;
  justification: string;
  correctionReason: string;
};

type Props = {
  schoolSlug: string;
  canManageAsAdmin?: boolean;
};

const STATUS_OPTIONS: { value: AttendanceStatus; label: string }[] = [
  { value: "present", label: "Presente" },
  { value: "absent", label: "Falta" },
  { value: "excused_absence", label: "Falta justificada" },
  { value: "late", label: "Atrasado" },
];

const localDate = () => {
  const now = new Date();
  return now.getFullYear()+"-"+String(now.getMonth()+1).padStart(2,"0")+"-"+String(now.getDate()).padStart(2,"0");
};
const blankDraft = (): Draft => ({status:"",minutesPresent:0,justification:"",correctionReason:""});
const labelStatus = (status: string) => STATUS_OPTIONS.find((item) => item.value===status)?.label ?? "Não marcado";
const minutesOf = (time: string) => {
  const [hours,minutes]=time.split(":").map(Number);
  return Number.isFinite(hours) && Number.isFinite(minutes) ? hours*60+minutes : 0;
};
const formatMinutes = (minutes: number) => {
  const safe=Math.max(0,minutes);
  return String(Math.floor(safe/60)).padStart(2,"0")+":"+String(safe%60).padStart(2,"0");
};

export default function SchoolAttendanceWorkspace({schoolSlug,canManageAsAdmin=false}:Props) {
  const [sessionDate,setSessionDate]=useState(localDate);
  const [classes,setClasses]=useState<ClassOption[]>([]);
  const [classId,setClassId]=useState("");
  const [workspace,setWorkspace]=useState<Workspace|null>(null);
  const [classSubjectId,setClassSubjectId]=useState("");
  const [academicTermId,setAcademicTermId]=useState("");
  const [teacherStaffId,setTeacherStaffId]=useState("");
  const [startsAt,setStartsAt]=useState("08:00");
  const [endsAt,setEndsAt]=useState("12:00");
  const [drafts,setDrafts]=useState<Record<string,Draft>>({});
  const [loadingClasses,setLoadingClasses]=useState(true);
  const [loadingWorkspace,setLoadingWorkspace]=useState(false);
  const [saving,setSaving]=useState(false);
  const [error,setError]=useState("");
  const [notice,setNotice]=useState("");
  const [reload,setReload]=useState(0);

  const apiRoot="/"+encodeURIComponent(schoolSlug)+"/api/academic/attendance";

  useEffect(()=>{
    const controller=new AbortController();
    setLoadingClasses(true);
    setError("");
    setClasses([]);
    setClassId("");
    setWorkspace(null);
    setDrafts({});
    void fetch(apiRoot+"?date="+encodeURIComponent(sessionDate),{
      method:"GET",cache:"no-store",headers:{Accept:"application/json"},signal:controller.signal,
    }).then(async(response)=>{
      const payload:unknown=await response.json().catch(()=>null);
      if(!response.ok) {
        const message=typeof payload==="object" && payload!==null && "error" in payload && typeof payload.error==="string"
          ? payload.error : "Não foi possível carregar as turmas disponíveis.";
        throw new Error(message);
      }
      if(typeof payload!=="object" || payload===null || !("classes" in payload) || !Array.isArray(payload.classes)) {
        throw new Error("A lista de turmas recebida é inválida.");
      }
      const next=payload.classes as ClassOption[];
      setClasses(next);
      setClassId((current)=>next.some((item)=>item.id===current)?current:(next[0]?.id??""));
      if(next.length===0) setNotice("Não há turmas atribuídas e abertas para esta data.");
      else setNotice("");
    }).catch((cause)=>{
      if(controller.signal.aborted)return;
      setClasses([]);
      setError(cause instanceof Error?cause.message:"Falha ao consultar turmas.");
    }).finally(()=>{if(!controller.signal.aborted)setLoadingClasses(false);});
    return ()=>controller.abort();
  },[apiRoot,sessionDate,reload]);

  useEffect(()=>{
    if(!classId) {setWorkspace(null);return;}
    const controller=new AbortController();
    setLoadingWorkspace(true);
    setError("");
    setWorkspace(null);
    setDrafts({});
    void fetch(apiRoot+"?date="+encodeURIComponent(sessionDate)+"&classId="+encodeURIComponent(classId),{
      method:"GET",cache:"no-store",headers:{Accept:"application/json"},signal:controller.signal,
    }).then(async(response)=>{
      const payload:unknown=await response.json().catch(()=>null);
      if(!response.ok) {
        const message=typeof payload==="object" && payload!==null && "error" in payload && typeof payload.error==="string"
          ? payload.error : "Não foi possível carregar a chamada da turma.";
        throw new Error(message);
      }
      if(typeof payload!=="object" || payload===null || !("workspace" in payload) || typeof payload.workspace!=="object" || payload.workspace===null) {
        throw new Error("O diário de classe recebido é inválido.");
      }
      const next=payload.workspace as Workspace;
      setWorkspace(next);
      setClassSubjectId((current)=>next.subjects.some((item)=>item.id===current)?current:(next.subjects[0]?.id??""));
      setAcademicTermId((current)=>next.academicTerms.some((item)=>item.id===current)?current:(next.academicTerms[0]?.id??""));
      setTeacherStaffId((current)=>next.staff.some((item)=>item.id===current)?current:(next.staff[0]?.id??""));
    }).catch((cause)=>{
      if(controller.signal.aborted)return;
      setError(cause instanceof Error?cause.message:"Falha ao consultar o diário da turma.");
    }).finally(()=>{if(!controller.signal.aborted)setLoadingWorkspace(false);});
    return ()=>controller.abort();
  },[apiRoot,classId,sessionDate,reload]);

  const selectedSession=useMemo(()=>workspace?.sessions.find((item)=>
    item.classSubjectId===classSubjectId && item.academicTermId===academicTermId &&
    item.startsAt===startsAt && item.endsAt===endsAt
  )??null,[workspace,classSubjectId,academicTermId,startsAt,endsAt]);

  useEffect(()=>{
    if(!workspace)return;
    const next:Record<string,Draft>={};
    for(const student of workspace.roster){
      const saved=selectedSession?.records.find((item)=>item.studentId===student.studentId);
      next[student.studentId]=saved?{
        status:saved.status,
        minutesPresent:saved.minutesPresent,
        justification:saved.justification??"",
        correctionReason:"",
      }:blankDraft();
    }
    setDrafts(next);
  },[workspace,selectedSession]);

  const duration=Math.max(0,minutesOf(endsAt)-minutesOf(startsAt));
  const counts=useMemo(()=>{
    const values=Object.values(drafts);
    return {
      total:workspace?.roster.length??0,
      marked:values.filter((item)=>item.status!=="").length,
      present:values.filter((item)=>item.status==="present").length,
      absent:values.filter((item)=>item.status==="absent").length,
      excused:values.filter((item)=>item.status==="excused_absence").length,
      late:values.filter((item)=>item.status==="late").length,
    };
  },[drafts,workspace]);

  const correctionInvalid=useMemo(()=>{
    if(!selectedSession)return false;
    return workspace?.roster.some((student)=>{
      const saved=selectedSession.records.find((item)=>item.studentId===student.studentId);
      const draft=drafts[student.studentId];
      if(!saved || !draft || draft.status==="")return false;
      const changed=draft.status!==saved.status || draft.minutesPresent!==saved.minutesPresent ||
        draft.justification!==(saved.justification??"");
      return changed && draft.correctionReason.trim().length<10;
    })??false;
  },[selectedSession,workspace,drafts]);

  const updateRow=useCallback((studentId:string,patch:Partial<Draft>)=>{
    setDrafts((current)=>({
      ...current,
      [studentId]:{...(current[studentId]??blankDraft()),...patch},
    }));
  },[]);

  function changeStatus(studentId:string,status:DraftStatus){
    const current=drafts[studentId]??blankDraft();
    const defaultMinutes=status==="present"?duration:status==="late"?Math.max(1,duration-15):0;
    updateRow(studentId,{status,minutesPresent:status===""?0:defaultMinutes});
  }

  async function save(event:FormEvent<HTMLFormElement>){
    event.preventDefault();
    setError("");
    setNotice("");
    if(!workspace || !classId || !classSubjectId || !academicTermId) {
      setError("Selecione turma, disciplina e período letivo antes de salvar.");
      return;
    }
    if(duration<1 || duration>480) {
      setError("O horário da aula deve ter duração entre 1 minuto e 8 horas.");
      return;
    }
    if(counts.marked!==counts.total) {
      setError("Marque a situação de todos os estudantes antes de concluir a chamada.");
      return;
    }
    if(correctionInvalid) {
      setError("Toda correção de uma chamada salva precisa de uma justificativa de pelo menos 10 caracteres.");
      return;
    }
    if(canManageAsAdmin && !teacherStaffId) {
      setError("Selecione o profissional responsável pela aula.");
      return;
    }
    const records=workspace.roster.map((student)=> {
      const row=drafts[student.studentId]??blankDraft();
      return {
        studentId:student.studentId,
        status:row.status as AttendanceStatus,
        minutesPresent:row.minutesPresent,
        justification:row.justification.trim()||null,
        correctionReason:row.correctionReason.trim()||null,
      };
    });
    setSaving(true);
    try{
      const response=await fetch(apiRoot,{
        method:"POST",
        headers:{"Content-Type":"application/json",Accept:"application/json"},
        cache:"no-store",
        body:JSON.stringify({
          classId,classSubjectId,academicTermId,teacherStaffId:canManageAsAdmin?teacherStaffId:null,
          sessionDate,startsAt,endsAt,records,
        }),
      });
      const payload:unknown=await response.json().catch(()=>null);
      if(!response.ok) {
        const message=typeof payload==="object" && payload!==null && "error" in payload && typeof payload.error==="string"
          ? payload.error:"Não foi possível salvar a chamada.";
        throw new Error(message);
      }
      const result=typeof payload==="object" && payload!==null && "result" in payload
        ? payload.result as {inserted:number;corrected:number;unchanged:number}
        : null;
      setNotice(result
        ? "Chamada salva: "+result.inserted+" marcações novas, "+result.corrected+" correções e "+result.unchanged+" sem alteração."
        : "Chamada salva com sucesso.");
      setReload((value)=>value+1);
    }catch(cause){
      setError(cause instanceof Error?cause.message:"Falha ao salvar a frequência.");
    }finally{
      setSaving(false);
    }
  }

  const selectedClass=classes.find((item)=>item.id===classId);
  const selectedSubject=workspace?.subjects.find((item)=>item.id===classSubjectId);
  const selectedTerm=workspace?.academicTerms.find((item)=>item.id===academicTermId);

  return (
    <main className={styles.page}>
      <header className={styles.hero}>
        <div>
          <span className={styles.eyebrow}>OPERAÇÃO PEDAGÓGICA</span>
          <h1>Chamada e frequência</h1>
          <p>Registre a presença por aula, turma e data. Cada alteração fica vinculada ao profissional e ao histórico acadêmico.</p>
        </div>
        <button className={styles.ghostButton} type="button" onClick={()=>setReload((value)=>value+1)} disabled={loadingClasses||loadingWorkspace||saving}>Atualizar</button>
      </header>

      <section className={styles.filters} aria-label="Seleção da aula">
        <label>Data da aula
          <input type="date" value={sessionDate} onChange={(event)=>setSessionDate(event.target.value)} />
        </label>
        <label>Turma
          <select value={classId} onChange={(event)=>setClassId(event.target.value)} disabled={loadingClasses||classes.length===0}>
            {classes.length===0?<option value="">Nenhuma turma disponível</option>:classes.map((item)=>
              <option value={item.id} key={item.id}>{item.name}{item.section?" · "+item.section:""} — {item.academicYearLabel}</option>
            )}
          </select>
        </label>
        <label>Disciplina / componente
          <select value={classSubjectId} onChange={(event)=>setClassSubjectId(event.target.value)} disabled={!workspace||workspace.subjects.length===0}>
            {workspace?.subjects.length?workspace.subjects.map((item)=><option value={item.id} key={item.id}>{item.name}</option>):<option value="">Nenhum componente cadastrado</option>}
          </select>
        </label>
        <label>Período letivo
          <select value={academicTermId} onChange={(event)=>setAcademicTermId(event.target.value)} disabled={!workspace||workspace.academicTerms.length===0}>
            {workspace?.academicTerms.length?workspace.academicTerms.map((item)=><option value={item.id} key={item.id}>{item.label}</option>):<option value="">Nenhum período aberto</option>}
          </select>
        </label>
        {canManageAsAdmin&&<label>Professor responsável
          <select value={teacherStaffId} onChange={(event)=>setTeacherStaffId(event.target.value)} disabled={!workspace||workspace.staff.length===0}>
            {workspace?.staff.length?workspace.staff.map((item)=><option value={item.id} key={item.id}>{item.jobTitle}{item.employeeCode?" · "+item.employeeCode:""}</option>):<option value="">Nenhum profissional atribuído</option>}
          </select>
        </label>}
        <label>Início
          <input type="time" value={startsAt} onChange={(event)=>setStartsAt(event.target.value)} />
        </label>
        <label>Término
          <input type="time" value={endsAt} onChange={(event)=>setEndsAt(event.target.value)} />
        </label>
      </section>

      {error&&<div className={styles.error} role="alert">{error}</div>}
      {notice&&<div className={styles.notice} role="status">{notice}</div>}

      {(loadingClasses||loadingWorkspace)&&<section className={styles.loading} aria-live="polite">Carregando turma, período e diário oficial…</section>}

      {!loadingClasses&&!loadingWorkspace&&classes.length===0&&!error&&
        <section className={styles.empty}><h2>Nenhuma turma atribuída</h2><p>Para registrar frequência, a Direção precisa abrir o ano e o período letivo, configurar a turma e vincular o profissional responsável.</p></section>}

      {!loadingWorkspace&&workspace&&(
        <>
          <section className={styles.summary}>
            <div><span>Estudantes na turma</span><strong>{counts.total}</strong></div>
            <div><span>Marcados</span><strong>{counts.marked}/{counts.total}</strong></div>
            <div><span>Presentes</span><strong>{counts.present}</strong></div>
            <div><span>Faltas</span><strong>{counts.absent}</strong></div>
            <div><span>Justificadas</span><strong>{counts.excused}</strong></div>
            <div><span>Atrasos</span><strong>{counts.late}</strong></div>
          </section>

          <form onSubmit={save} className={styles.sheet}>
            <div className={styles.sheetHeader}>
              <div>
                <span className={styles.eyebrow}>DIÁRIO DE CLASSE</span>
                <h2>{workspace.classInfo.name}{workspace.classInfo.section?" · "+workspace.classInfo.section:""}</h2>
                <p>{workspace.classInfo.educationStageName} · {selectedSubject?.name??"Componente não selecionado"} · {selectedTerm?.label??"Período não selecionado"}</p>
              </div>
              <span className={styles.rosterCount}>{workspace.roster.length} estudantes</span>
            </div>

            {workspace.roster.length===0?<p className={styles.empty}>Não há estudantes com vínculo ativo nesta turma para a data selecionada.</p>:
              <div className={styles.tableWrap}>
                <table>
                  <thead><tr><th>Estudante</th><th>Registro</th><th>Situação</th><th>Minutos presentes</th><th>Justificativa / correção</th></tr></thead>
                  <tbody>
                    {workspace.roster.map((student)=>{
                      const row=drafts[student.studentId]??blankDraft();
                      const saved=selectedSession?.records.find((item)=>item.studentId===student.studentId);
                      const changed=Boolean(saved&&row.status!==""&&(
                        row.status!==saved.status||row.minutesPresent!==saved.minutesPresent||row.justification!==(saved.justification??"")
                      ));
                      return <tr key={student.studentId}>
                        <td><strong>{student.fullName}</strong><small>{student.placementStartsOn}{student.placementEndsOn?" a "+student.placementEndsOn:""}</small></td>
                        <td>{student.registrationNumber??"—"}</td>
                        <td>
                          <select aria-label={"Situação de "+student.fullName} value={row.status} onChange={(event)=>changeStatus(student.studentId,event.target.value as DraftStatus)}>
                            <option value="">Selecione</option>
                            {STATUS_OPTIONS.map((option)=><option value={option.value} key={option.value}>{option.label}</option>)}
                          </select>
                        </td>
                        <td><input className={styles.minutesInput} type="number" min={0} max={Math.max(0,duration)} step={1} value={row.minutesPresent} onChange={(event)=>updateRow(student.studentId,{minutesPresent:Number(event.target.value)})} aria-label={"Minutos presentes de "+student.fullName}/></td>
                        <td className={styles.reasonCell}>
                          {row.status==="excused_absence"&&<input value={row.justification} onChange={(event)=>updateRow(student.studentId,{justification:event.target.value})} placeholder="Motivo da falta" aria-label={"Motivo da falta de "+student.fullName}/>}
                          {changed&&<textarea value={row.correctionReason} onChange={(event)=>updateRow(student.studentId,{correctionReason:event.target.value})} rows={2} placeholder="Motivo da correção (mínimo 10 caracteres)" aria-label={"Motivo da correção de "+student.fullName}/>}
                          {!changed&&row.status!=="excused_absence"&&<span className={styles.muted}>{saved?"Registro já salvo":"—"}</span>}
                        </td>
                      </tr>;
                    })}
                  </tbody>
                </table>
              </div>
            }

            <footer className={styles.sheetFooter}>
              <p>{selectedSession?"Esta aula já possui uma chamada salva. Alterações exigem justificativa e permanecem no histórico.":"A chamada só será concluída quando todos os estudantes tiverem uma situação marcada."}</p>
              <button className={styles.saveButton} type="submit" disabled={saving||workspace.roster.length===0||counts.marked!==counts.total||correctionInvalid||!selectedSubject||!selectedTerm||(canManageAsAdmin&&!teacherStaffId)}>
                {saving?"Salvando chamada…":selectedSession?"Salvar alterações":"Concluir chamada"}
              </button>
            </footer>
          </form>
        </>
      )}

      {!loadingWorkspace&&workspace&&(!workspace.subjects.length||!workspace.academicTerms.length)&&
        <p className={styles.warning}>A chamada depende de um componente curricular e de um período letivo aberto para esta data.</p>}
      <p className={styles.footnote}>A frequência é gravada no PostgreSQL da escola quando o Supabase institucional está configurado. Esta tela não usa dados demonstrativos como registros oficiais.</p>
    </main>
  );
}
