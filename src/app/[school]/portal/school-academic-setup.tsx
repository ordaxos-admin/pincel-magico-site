"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import styles from "./school-academic-setup.module.css";

type Stage = {
  id: string;
  code: string;
  name: string;
  educationLevel: string;
  evaluationMode: string;
  sequenceOrder: number;
  isActive: boolean;
  approvedBy: string | null;
  approvedAt: string | null;
};

type AcademicYear = {
  id: string;
  label: string;
  startsOn: string;
  endsOn: string;
  status: string;
};

type AcademicTerm = {
  id: string;
  academicYearId: string;
  label: string;
  termType: string;
  sequenceOrder: number;
  startsOn: string;
  endsOn: string;
  status: string;
};

type SchoolClass = {
  id: string;
  academicYearId: string;
  educationStageId: string;
  name: string;
  section: string;
  shift: string;
  room: string | null;
  capacity: number | null;
  status: string;
};

type SetupData = {
  stages: Stage[];
  academicYears: AcademicYear[];
  academicTerms: AcademicTerm[];
  classes: SchoolClass[];
};

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, {
    ...init,
    cache: "no-store",
    headers: {
      Accept: "application/json",
      ...(init?.body ? { "Content-Type": "application/json" } : {}),
      ...init?.headers,
    },
  });
  const payload: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const message = payload && typeof payload === "object" && "error" in payload &&
      typeof payload.error === "string"
      ? payload.error
      : "Não foi possível concluir a operação.";
    throw new Error(message);
  }
  return payload as T;
}

function formatDate(value: string): string {
  const date = new Date(value + "T00:00:00");
  return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString("pt-BR");
}

const SHIFT_LABELS: Record<string, string> = {
  morning: "Matutino",
  afternoon: "Vespertino",
  evening: "Noturno",
  full_time: "Integral",
  custom: "Personalizado",
};

const TERM_TYPE_LABELS: Record<string, string> = {
  bimester: "Bimestre",
  trimester: "Trimestre",
  semester: "Semestre",
  annual: "Anual",
  custom: "Personalizado",
};

export default function SchoolAcademicSetup({ schoolSlug }: { schoolSlug: string }) {
  const baseUrl = `/${schoolSlug}/api/academic-setup`;
  const [data, setData] = useState<SetupData | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [approvingStageId, setApprovingStageId] = useState<string | null>(null);
  const [selectedYearId, setSelectedYearId] = useState("");
  const [selectedStageId, setSelectedStageId] = useState("");
  const [yearLabel, setYearLabel] = useState("");
  const [yearStartsOn, setYearStartsOn] = useState("");
  const [yearEndsOn, setYearEndsOn] = useState("");
  const [termLabel, setTermLabel] = useState("");
  const [termType, setTermType] = useState("bimester");
  const [termStartsOn, setTermStartsOn] = useState("");
  const [termEndsOn, setTermEndsOn] = useState("");
  const [openingYearId, setOpeningYearId] = useState<string | null>(null);
  const [className, setClassName] = useState("");
  const [classSection, setClassSection] = useState("");
  const [classShift, setClassShift] = useState("morning");
  const [classRoom, setClassRoom] = useState("");
  const [classCapacity, setClassCapacity] = useState("");
  const [errorMessage, setErrorMessage] = useState("");
  const [notice, setNotice] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setErrorMessage("");
    try {
      const setup = await requestJson<SetupData>(baseUrl);
      setData(setup);
      setSelectedYearId((current) =>
        current && setup.academicYears.some((item) => item.id === current)
          ? current
          : setup.academicYears[0]?.id ?? "",
      );
      setSelectedStageId((current) =>
        current && setup.stages.some((item) => item.id === current && item.isActive)
          ? current
          : setup.stages.find((item) => item.isActive)?.id ?? "",
      );
    } catch (error) {
      setData(null);
      setErrorMessage((error as Error).message);
    } finally {
      setLoading(false);
    }
  }, [baseUrl]);

  useEffect(() => {
    void load();
  }, [load]);

  const stageById = useMemo(
    () => new Map((data?.stages ?? []).map((stage) => [stage.id, stage])),
    [data],
  );
  const yearById = useMemo(
    () => new Map((data?.academicYears ?? []).map((year) => [year.id, year])),
    [data],
  );
  const selectedYear = data?.academicYears.find((year) => year.id === selectedYearId) ?? null;
  const selectedYearTerms = data?.academicTerms.filter((term) => term.academicYearId === selectedYearId) ?? [];
  const approvedStages = data?.stages.filter((stage) => stage.isActive && stage.approvedAt) ?? [];
  const pendingStages = data?.stages.filter((stage) => !stage.isActive || !stage.approvedAt) ?? [];

  async function createYear(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setErrorMessage("");
    setNotice("");
    try {
      const created = await requestJson<{ academicYear: AcademicYear }>(baseUrl, {
        method: "POST",
        body: JSON.stringify({
          action: "create_year",
          label: yearLabel,
          startsOn: yearStartsOn,
          endsOn: yearEndsOn,
        }),
      });
      setSelectedYearId(created.academicYear.id);
      setYearLabel("");
      setYearStartsOn("");
      setYearEndsOn("");
      setNotice("Ano letivo cadastrado como planejado. A abertura operacional deve ocorrer após a validação do calendário.");
      await load();
    } catch (error) {
      setErrorMessage((error as Error).message);
    } finally {
      setSaving(false);
    }
  }

  async function createTerm(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedYearId) return;
    setSaving(true);
    setErrorMessage("");
    setNotice("");
    try {
      await requestJson<{ academicTerm: AcademicTerm }>(`${baseUrl}/terms`, {
        method: "POST",
        body: JSON.stringify({
          academicYearId: selectedYearId,
          label: termLabel,
          termType,
          startsOn: termStartsOn,
          endsOn: termEndsOn,
        }),
      });
      setTermLabel("");
      setTermStartsOn("");
      setTermEndsOn("");
      setNotice("Período acadêmico cadastrado. A sequência e as datas foram validadas pelo banco.");
      await load();
    } catch (error) {
      setErrorMessage((error as Error).message);
    } finally {
      setSaving(false);
    }
  }

  async function openYear(year: AcademicYear) {
    setOpeningYearId(year.id);
    setErrorMessage("");
    setNotice("");
    try {
      await requestJson<{ academicYearId: string; status: string }>(
        `${baseUrl}/years/${year.id}/open`,
        { method: "POST" },
      );
      setNotice(`Ano letivo ${year.label} aberto. Os períodos planejados foram ativados na mesma transação.`);
      await load();
    } catch (error) {
      setErrorMessage((error as Error).message);
    } finally {
      setOpeningYearId(null);
    }
  }

  async function approveStage(stage: Stage) {
    setApprovingStageId(stage.id);
    setErrorMessage("");
    setNotice("");
    try {
      await requestJson<{ stage: Stage }>(`${baseUrl}/stages/${stage.id}/approve`, {
        method: "POST",
      });
      setNotice(`Etapa aprovada: ${stage.name}.`);
      await load();
    } catch (error) {
      setErrorMessage((error as Error).message);
    } finally {
      setApprovingStageId(null);
    }
  }

  async function createClass(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setErrorMessage("");
    setNotice("");
    try {
      await requestJson<{ schoolClass: SchoolClass }>(`${baseUrl}/classes`, {
        method: "POST",
        body: JSON.stringify({
          academicYearId: selectedYearId,
          educationStageId: selectedStageId,
          name: className,
          section: classSection,
          shift: classShift,
          room: classRoom || null,
          capacity: classCapacity ? Number(classCapacity) : null,
        }),
      });
      setClassName("");
      setClassSection("");
      setClassRoom("");
      setClassCapacity("");
      setNotice("Turma criada. A capacidade e o vínculo acadêmico foram registrados.");
      await load();
    } catch (error) {
      setErrorMessage((error as Error).message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <main className={styles.page}>
      <header className={styles.header}>
        <div>
          <p className={styles.eyebrow}>CENTRO EDUCACIONAL PINCEL MÁGICO · DIREÇÃO</p>
          <h1>Configuração acadêmica</h1>
          <p className={styles.subtitle}>
            Aprove as etapas oficiais, cadastre anos letivos e organize as turmas da escola.
          </p>
        </div>
        <button className={styles.secondaryButton} type="button" onClick={() => void load()} disabled={loading}>
          Atualizar dados
        </button>
      </header>

      {errorMessage && <div className={styles.error} role="alert">{errorMessage}</div>}
      {notice && <div className={styles.notice} role="status">{notice}</div>}

      {loading && <p className={styles.loading}>Carregando configuração oficial...</p>}
      {!loading && !data && (
        <section className={styles.empty}>
          <h2>Base oficial indisponível</h2>
          <p>A configuração será habilitada quando a conexão exclusiva do Supabase da escola estiver pronta. Nenhum dado será criado localmente como registro oficial.</p>
        </section>
      )}

      {data && (
        <>
          <div className={styles.metrics}>
            <div><span>Etapas aprovadas</span><strong>{approvedStages.length}</strong></div>
            <div><span>Etapas aguardando Direção</span><strong>{pendingStages.length}</strong></div>
            <div><span>Anos letivos cadastrados</span><strong>{data.academicYears.length}</strong></div>
            <div><span>Turmas registradas</span><strong>{data.classes.length}</strong></div>
          </div>

          <section className={styles.panel}>
            <div className={styles.sectionHeader}>
              <div>
                <p className={styles.eyebrow}>1 · GOVERNANÇA PEDAGÓGICA</p>
                <h2>Etapas de ensino</h2>
                <p>Os 13 níveis iniciais são uma configuração piloto. A Direção deve validar cada etapa antes de liberar turmas.</p>
              </div>
              <span className={styles.counter}>{pendingStages.length} pendente(s)</span>
            </div>

            <div className={styles.stageGrid}>
              {data.stages.map((stage) => (
                <article className={styles.stageCard} key={stage.id}>
                  <div className={styles.stageTop}>
                    <span className={stage.isActive && stage.approvedAt ? styles.approved : styles.pending}>
                      {stage.isActive && stage.approvedAt ? "Aprovada" : "Aguardando"}
                    </span>
                    <small>{stage.code.toUpperCase()}</small>
                  </div>
                  <h3>{stage.name}</h3>
                  <p>
                    {stage.educationLevel === "early_childhood" ? "Educação Infantil" : "Ensino Fundamental"}
                    {" · "}
                    {stage.evaluationMode === "developmental" ? "Avaliação descritiva" : stage.evaluationMode === "mixed" ? "Avaliação mista" : "Avaliação numérica"}
                  </p>
                  {stage.approvedAt ? (
                    <small className={styles.approvedAt}>Aprovada em {formatDate(stage.approvedAt.slice(0, 10))}</small>
                  ) : (
                    <button
                      className={styles.secondaryButton}
                      type="button"
                      onClick={() => void approveStage(stage)}
                      disabled={approvingStageId !== null}
                    >
                      {approvingStageId === stage.id ? "Aprovando..." : "Aprovar esta etapa"}
                    </button>
                  )}
                </article>
              ))}
            </div>
          </section>

          <div className={styles.twoColumns}>
            <section className={styles.panel}>
              <p className={styles.eyebrow}>2 · CALENDÁRIO ESCOLAR</p>
              <h2>Novo ano letivo</h2>
              <p>O cadastro inicia em estado planejado; não abre automaticamente o calendário escolar.</p>
              <form className={styles.form} onSubmit={createYear}>
                <label>
                  <span>Nome / identificação</span>
                  <input value={yearLabel} onChange={(event) => setYearLabel(event.target.value)} placeholder="Ex.: 2027" minLength={2} maxLength={40} required />
                </label>
                <div className={styles.dateGrid}>
                  <label>
                    <span>Início</span>
                    <input type="date" value={yearStartsOn} onChange={(event) => setYearStartsOn(event.target.value)} required />
                  </label>
                  <label>
                    <span>Término</span>
                    <input type="date" value={yearEndsOn} onChange={(event) => setYearEndsOn(event.target.value)} required />
                  </label>
                </div>
                <button className={styles.primaryButton} type="submit" disabled={saving}>
                  {saving ? "Salvando..." : "Cadastrar ano planejado"}
                </button>
              </form>

              <div className={styles.listBlock}>
                <h3>Anos cadastrados</h3>
                {data.academicYears.length === 0 ? (
                  <p className={styles.muted}>Nenhum ano letivo cadastrado.</p>
                ) : data.academicYears.map((year) => (
                  <div className={styles.listRow} key={year.id}>
                    <span><strong>{year.label}</strong><small>{formatDate(year.startsOn)} a {formatDate(year.endsOn)}</small></span>
                    <span className={year.status === "open" ? styles.approved : styles.pending}>{year.status === "planned" ? "Planejado" : year.status === "open" ? "Aberto" : year.status}</span>
                  </div>
                ))}
              </div>

              <div className={styles.listBlock}>
                <h3>Calendário do ano selecionado</h3>
                <label className={styles.form}>
                  <span>Escolha o ano letivo</span>
                  <select value={selectedYearId} onChange={(event) => setSelectedYearId(event.target.value)}>
                    <option value="">Selecione o ano</option>
                    {data.academicYears.map((year) => (
                      <option value={year.id} key={year.id}>{year.label} · {year.status === "planned" ? "Planejado" : year.status === "open" ? "Aberto" : year.status}</option>
                    ))}
                  </select>
                </label>
                {selectedYear ? (
                  <>
                    <p className={styles.muted}>
                      {selectedYear.label}: {formatDate(selectedYear.startsOn)} a {formatDate(selectedYear.endsOn)}
                    </p>
                    {selectedYear.status === "planned" && (
                      <form className={styles.form} onSubmit={createTerm}>
                        <label>
                          <span>Nome do período</span>
                          <input value={termLabel} onChange={(event) => setTermLabel(event.target.value)} placeholder="Ex.: 1º bimestre" minLength={2} maxLength={80} required />
                        </label>
                        <label>
                          <span>Tipo do período</span>
                          <select value={termType} onChange={(event) => setTermType(event.target.value)}>
                            <option value="bimester">Bimestre</option>
                            <option value="trimester">Trimestre</option>
                            <option value="semester">Semestre</option>
                            <option value="annual">Anual</option>
                            <option value="custom">Personalizado</option>
                          </select>
                        </label>
                        <div className={styles.dateGrid}>
                          <label>
                            <span>Início do período</span>
                            <input type="date" min={selectedYear.startsOn} max={selectedYear.endsOn} value={termStartsOn} onChange={(event) => setTermStartsOn(event.target.value)} required />
                          </label>
                          <label>
                            <span>Término do período</span>
                            <input type="date" min={termStartsOn || selectedYear.startsOn} max={selectedYear.endsOn} value={termEndsOn} onChange={(event) => setTermEndsOn(event.target.value)} required />
                          </label>
                        </div>
                        <button className={styles.secondaryButton} type="submit" disabled={saving}>
                          {saving ? "Salvando..." : "Adicionar período"}
                        </button>
                      </form>
                    )}
                    {selectedYearTerms.length === 0 ? (
                      <p className={styles.muted}>Nenhum período cadastrado. Configure o calendário para poder abrir o ano.</p>
                    ) : selectedYearTerms.map((term) => (
                      <div className={styles.listRow} key={term.id}>
                        <span>
                          <strong>{term.sequenceOrder}. {term.label}</strong>
                          <small>{TERM_TYPE_LABELS[term.termType] ?? term.termType} · {formatDate(term.startsOn)} a {formatDate(term.endsOn)}</small>
                        </span>
                        <span className={term.status === "open" ? styles.approved : styles.pending}>{term.status === "open" ? "Aberto" : "Planejado"}</span>
                      </div>
                    ))}
                    {selectedYear.status === "planned" && (
                      <button
                        className={styles.primaryButton}
                        type="button"
                        onClick={() => void openYear(selectedYear)}
                        disabled={selectedYearTerms.length === 0 || saving || openingYearId !== null}
                      >
                        {openingYearId === selectedYear.id ? "Abrindo..." : "Abrir ano letivo"}
                      </button>
                    )}
                    {selectedYear.status === "open" && (
                      <p className={styles.muted}>Ano aberto. Os períodos já estão ativos e o calendário não pode ser reconfigurado.</p>
                    )}
                  </>
                ) : (
                  <p className={styles.muted}>Cadastre ou selecione um ano letivo para configurar seus períodos.</p>
                )}
              </div>
            </section>

            <section className={styles.panel}>
              <p className={styles.eyebrow}>3 · ORGANIZAÇÃO DAS TURMAS</p>
              <h2>Nova turma</h2>
              <p>Somente etapas aprovadas e anos planejados/abertos podem receber turmas ativas.</p>
              <form className={styles.form} onSubmit={createClass}>
                <label>
                  <span>Ano letivo</span>
                  <select value={selectedYearId} onChange={(event) => setSelectedYearId(event.target.value)} required>
                    <option value="">Selecione o ano</option>
                    {data.academicYears.filter((year) => year.status === "planned" || year.status === "open").map((year) => (
                      <option value={year.id} key={year.id}>{year.label}</option>
                    ))}
                  </select>
                </label>
                <label>
                  <span>Etapa aprovada</span>
                  <select value={selectedStageId} onChange={(event) => setSelectedStageId(event.target.value)} required>
                    <option value="">Selecione a etapa</option>
                    {approvedStages.map((stage) => <option value={stage.id} key={stage.id}>{stage.name}</option>)}
                  </select>
                </label>
                <div className={styles.formGrid}>
                  <label>
                    <span>Nome da turma</span>
                    <input value={className} onChange={(event) => setClassName(event.target.value)} placeholder="Ex.: G2 A" minLength={2} maxLength={80} required />
                  </label>
                  <label>
                    <span>Seção</span>
                    <input value={classSection} onChange={(event) => setClassSection(event.target.value)} placeholder="A" maxLength={30} />
                  </label>
                </div>
                <div className={styles.formGrid}>
                  <label>
                    <span>Turno</span>
                    <select value={classShift} onChange={(event) => setClassShift(event.target.value)}>
                      <option value="morning">Matutino</option>
                      <option value="afternoon">Vespertino</option>
                      <option value="evening">Noturno</option>
                      <option value="full_time">Integral</option>
                      <option value="custom">Personalizado</option>
                    </select>
                  </label>
                  <label>
                    <span>Sala</span>
                    <input value={classRoom} onChange={(event) => setClassRoom(event.target.value)} maxLength={40} placeholder="Opcional" />
                  </label>
                </div>
                <label>
                  <span>Capacidade máxima (opcional)</span>
                  <input type="number" min="1" max="200" step="1" value={classCapacity} onChange={(event) => setClassCapacity(event.target.value)} placeholder="Sem limite definido" />
                </label>
                <button className={styles.primaryButton} type="submit" disabled={saving || !selectedYearId || !selectedStageId}>
                  {saving ? "Salvando..." : "Criar turma ativa"}
                </button>
              </form>
            </section>
          </div>

          <section className={styles.panel}>
            <p className={styles.eyebrow}>4 · CADASTRO CANÔNICO</p>
            <h2>Turmas registradas</h2>
            {data.classes.length === 0 ? (
              <p className={styles.muted}>Nenhuma turma ativa cadastrada até o momento.</p>
            ) : (
              <div className={styles.classTableWrap}>
                <table className={styles.classTable}>
                  <thead>
                    <tr><th>Turma</th><th>Etapa</th><th>Ano letivo</th><th>Turno</th><th>Capacidade</th><th>Estado</th></tr>
                  </thead>
                  <tbody>
                    {data.classes.map((item) => (
                      <tr key={item.id}>
                        <td><strong>{item.name}{item.section ? ` · ${item.section}` : ""}</strong>{item.room && <small>Sala {item.room}</small>}</td>
                        <td>{stageById.get(item.educationStageId)?.name ?? "Etapa indisponível"}</td>
                        <td>{yearById.get(item.academicYearId)?.label ?? "Ano indisponível"}</td>
                        <td>{SHIFT_LABELS[item.shift] ?? item.shift}</td>
                        <td>{item.capacity ?? "Não definida"}</td>
                        <td><span className={item.status === "active" ? styles.approved : styles.pending}>{item.status === "active" ? "Ativa" : item.status}</span></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      )}
    </main>
  );
}
