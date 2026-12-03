"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import styles from "./student-registry.module.css";
import StudentRecordManagement from "./student-record-management";

type Student = {
  id: string;
  registrationNumber: string | null;
  fullName: string;
  preferredName: string | null;
  birthDate: string | null;
  educationStageId: string | null;
  recordStatus: string;
  enrolledAt: string | null;
  leftAt: string | null;
  currentClass: {
    id: string;
    name: string;
    section: string;
    shift: string;
    academicYearLabel: string;
  } | null;
  primaryGuardianName: string | null;
};

type Guardian = {
  id: string;
  contactId: string;
  fullName: string;
  email: string | null;
  phone: string | null;
  relationship: string;
  isLegalResponsible: boolean;
  isFinancialResponsible: boolean;
  authorizedPickup: boolean;
  canViewAcademic: boolean;
  canViewFinance: boolean;
  isPrimary: boolean;
  status: string;
};

type StudentDocument = {
  id: string;
  documentType: string;
  originalFileName: string;
  status: string;
  uploadedAt: string | null;
  reviewedAt: string | null;
  reviewReason: string | null;
};

type ClassHistory = {
  id: string;
  classId: string;
  className: string;
  section: string;
  shift: string;
  academicYearLabel: string;
  startsOn: string;
  endsOn: string | null;
  status: string;
  startedBy: string | null;
  endedBy: string | null;
  changeReason: string | null;
  endReason: string | null;
};

type StudentDetail = {
  student: Student;
  guardians: Guardian[];
  documents: StudentDocument[];
  classHistory: ClassHistory[];
};

type ClassOption = {
  id: string;
  name: string;
  section: string;
  shift: string;
  room: string | null;
  academicYearLabel: string;
  educationStageName: string;
  capacity: number | null;
  occupied: number;
  availableSpots: number | null;
  full: boolean;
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
    const message = payload && typeof payload === "object" &&
      "error" in payload && typeof payload.error === "string"
      ? payload.error
      : "NÃƒÂ£o foi possÃƒÂ­vel concluir a operaÃƒÂ§ÃƒÂ£o.";
    throw new Error(message);
  }
  return payload as T;
}

function localDateValue(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function formatDate(value: string | null): string {
  if (!value) return "NÃƒÂ£o informado";
  const date = new Date(value + (value.length === 10 ? "T00:00:00" : ""));
  return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString("pt-BR");
}

const STATUS_LABELS: Record<string, string> = {
  active: "Ativo",
  inactive: "Inativo",
  transferred: "Transferido",
  graduated: "ConcluÃƒÂ­do",
  cancelled: "Cancelado",
};

const SHIFT_LABELS: Record<string, string> = {
  morning: "Matutino",
  afternoon: "Vespertino",
  evening: "Noturno",
  full_time: "Integral",
  custom: "Personalizado",
};

const REASON_LABELS: Record<string, string> = {
  reclassification: "ReclassificaÃƒÂ§ÃƒÂ£o",
  promotion: "PromoÃƒÂ§ÃƒÂ£o",
  capacity_change: "AdequaÃƒÂ§ÃƒÂ£o de capacidade",
  administrative_correction: "CorreÃƒÂ§ÃƒÂ£o administrativa",
  other: "Outro motivo",
};

const DOCUMENT_LABELS: Record<string, string> = {
  birth_certificate: "CertidÃƒÂ£o de nascimento",
  identity_document: "Documento de identificaÃƒÂ§ÃƒÂ£o",
  proof_of_address: "Comprovante de residÃƒÂªncia",
  health_record: "Carteira de saÃƒÂºde / vacinaÃƒÂ§ÃƒÂ£o",
  enrollment_form: "Ficha de matrÃƒÂ­cula",
  student_photo: "Foto do estudante",
  transfer_record: "HistÃƒÂ³rico / transferÃƒÂªncia",
  other: "Outro documento",
};

const DOCUMENT_STATUS_LABELS: Record<string, string> = {
  pending_upload: "Aguardando envio",
  received: "Recebido",
  verified: "Verificado",
  rejected: "Rejeitado",
  archived: "Arquivado",
};

export default function StudentRegistry({ schoolSlug }: { schoolSlug: string }) {
  const baseUrl = `/${schoolSlug}/api/students`;
  const [students, setStudents] = useState<Student[]>([]);
  const [detail, setDetail] = useState<StudentDetail | null>(null);
  const [classOptions, setClassOptions] = useState<ClassOption[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("active");
  const [effectiveOn, setEffectiveOn] = useState(localDateValue);
  const [targetClassId, setTargetClassId] = useState("");
  const [reason, setReason] = useState("reclassification");
  const [loading, setLoading] = useState(true);
  const [detailLoading, setDetailLoading] = useState(false);
  const [optionsLoading, setOptionsLoading] = useState(false);
  const [transferring, setTransferring] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [notice, setNotice] = useState("");

  const loadStudents = useCallback(async () => {
    setLoading(true);
    setErrorMessage("");
    try {
      const result = await requestJson<{ students: Student[] }>(
        `${baseUrl}?status=${encodeURIComponent(statusFilter)}`,
      );
      setStudents(result.students);
    } catch (error) {
      setStudents([]);
      setErrorMessage((error as Error).message);
    } finally {
      setLoading(false);
    }
  }, [baseUrl, statusFilter]);

  const openStudent = useCallback(async (studentId: string) => {
    setSelectedId(studentId);
    setDetail(null);
    setClassOptions([]);
    setTargetClassId("");
    setNotice("");
    setErrorMessage("");
    setDetailLoading(true);
    try {
      const result = await requestJson<StudentDetail>(`${baseUrl}/${studentId}`);
      setDetail(result);
    } catch (error) {
      setErrorMessage((error as Error).message);
    } finally {
      setDetailLoading(false);
    }
  }, [baseUrl]);

  const loadClassOptions = useCallback(async () => {
    if (!detail || detail.student.recordStatus !== "active") {
      setClassOptions([]);
      return;
    }
    setOptionsLoading(true);
    try {
      const result = await requestJson<{ classes: ClassOption[] }>(
        `${baseUrl}/${detail.student.id}/class-options?effectiveOn=${encodeURIComponent(effectiveOn)}`,
      );
      const nextOptions = result.classes.filter((item) => item.id !== detail.student.currentClass?.id);
      setClassOptions(nextOptions);
      setTargetClassId((current) =>
        current && nextOptions.some((item) => item.id === current && !item.full)
          ? current
          : nextOptions.find((item) => !item.full)?.id ?? "",
      );
    } catch (error) {
      setClassOptions([]);
      setErrorMessage((error as Error).message);
    } finally {
      setOptionsLoading(false);
    }
  }, [baseUrl, detail, effectiveOn]);

  useEffect(() => {
    void loadStudents();
  }, [loadStudents]);

  useEffect(() => {
    void loadClassOptions();
  }, [loadClassOptions]);

  const visibleStudents = useMemo(() => {
    const normalized = search.trim().toLocaleLowerCase("pt-BR");
    if (!normalized) return students;
    return students.filter((student) =>
      student.fullName.toLocaleLowerCase("pt-BR").includes(normalized) ||
      (student.registrationNumber ?? "").toLocaleLowerCase("pt-BR").includes(normalized) ||
      (student.primaryGuardianName ?? "").toLocaleLowerCase("pt-BR").includes(normalized),
    );
  }, [search, students]);

  const selectedOption = classOptions.find((item) => item.id === targetClassId) ?? null;
  const isCurrentClass = (detail?.student.currentClass?.id ?? "") === targetClassId;

  async function transferStudent(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!detail || !targetClassId || !selectedOption || selectedOption.full || isCurrentClass) return;
    setTransferring(true);
    setErrorMessage("");
    setNotice("");
    try {
      await requestJson<{ placementId: string; transferred: boolean }>(
        `${baseUrl}/${detail.student.id}/class-transfer`,
        {
          method: "POST",
          body: JSON.stringify({
            targetClassId,
            effectiveOn,
            reason,
          }),
        },
      );
      setNotice(`MovimentaÃƒÂ§ÃƒÂ£o de ${detail.student.fullName} concluÃƒÂ­da. O histÃƒÂ³rico anterior foi preservado.`);
      await Promise.all([loadStudents(), openStudent(detail.student.id)]);
    } catch (error) {
      setErrorMessage((error as Error).message);
    } finally {
      setTransferring(false);
    }
  }

  return (
    <main className={styles.page}>
      <header className={styles.header}>
        <div>
          <p className={styles.eyebrow}>CENTRO EDUCACIONAL PINCEL MÃƒÂGICO Ã‚Â· SECRETARIA</p>
          <h1>Cadastro de estudantes</h1>
          <p className={styles.subtitle}>Ficha individual, responsÃƒÂ¡veis, documentos e histÃƒÂ³rico acadÃƒÂªmico em um ÃƒÂºnico registro.</p>
        </div>
        <button className={styles.secondaryButton} type="button" onClick={() => {
          void loadStudents();
          if (selectedId) void openStudent(selectedId);
        }} disabled={loading || detailLoading}>
          Atualizar dados
        </button>
      </header>

      {errorMessage && <div className={styles.error} role="alert">{errorMessage}</div>}
      {notice && <div className={styles.notice} role="status">{notice}</div>}

      <div className={styles.metrics}>
        <div><span>Exibidos</span><strong>{students.length}</strong></div>
        <div><span>Ativos</span><strong>{students.filter((item) => item.recordStatus === "active").length}</strong></div>
        <div><span>Com turma atual</span><strong>{students.filter((item) => item.currentClass).length}</strong></div>
      </div>

      <div className={styles.workspace}>
        <section className={styles.listPanel} aria-labelledby="students-title">
          <div className={styles.panelHeading}>
            <div>
              <h2 id="students-title">Estudantes</h2>
              <p>Cadastro canÃƒÂ´nico da escola</p>
            </div>
            <label className={styles.statusFilter}>
              <span>SituaÃƒÂ§ÃƒÂ£o</span>
              <select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}>
                <option value="active">Ativos</option>
                <option value="inactive">Inativos</option>
                <option value="transferred">Transferidos</option>
                <option value="graduated">ConcluÃƒÂ­dos</option>
                <option value="cancelled">Cancelados</option>
                <option value="all">Todos</option>
              </select>
            </label>
          </div>
          <input
            className={styles.search}
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Buscar estudante, matrÃƒÂ­cula ou responsÃƒÂ¡vel"
            aria-label="Buscar estudante, matrÃƒÂ­cula ou responsÃƒÂ¡vel"
          />
          {loading ? (
            <p className={styles.empty}>Carregando cadastro...</p>
          ) : visibleStudents.length === 0 ? (
            <p className={styles.empty}>Nenhum estudante encontrado neste filtro.</p>
          ) : (
            <div className={styles.studentList}>
              {visibleStudents.map((student) => (
                <button
                  type="button"
                  key={student.id}
                  className={`${styles.studentItem} ${selectedId === student.id ? styles.studentItemSelected : ""}`}
                  onClick={() => void openStudent(student.id)}
                >
                  <span className={styles.studentTop}>
                    <strong>{student.preferredName || student.fullName}</strong>
                    <span className={student.recordStatus === "active" ? styles.goodTag : styles.status}>
                      {STATUS_LABELS[student.recordStatus] ?? student.recordStatus}
                    </span>
                  </span>
                  <span className={styles.studentMeta}>
                    {student.registrationNumber ? `MatrÃƒÂ­cula ${student.registrationNumber}` : "MatrÃƒÂ­cula nÃƒÂ£o informada"}
                    {" Ã‚Â· "}
                    {student.currentClass
                      ? `${student.currentClass.name}${student.currentClass.section ? ` Ã‚Â· ${student.currentClass.section}` : ""}`
                      : "Sem turma atual"}
                  </span>
                  {student.primaryGuardianName && (
                    <span className={styles.studentGuardian}>ResponsÃƒÂ¡vel: {student.primaryGuardianName}</span>
                  )}
                </button>
              ))}
            </div>
          )}
        </section>

        <section className={styles.detailPanel} aria-labelledby="student-detail-title">
          {!selectedId ? (
            <div className={styles.emptyDetail}>
              <span className={styles.emptyIcon}>Ã¢â€”Å½</span>
              <h2 id="student-detail-title">Ficha individual</h2>
              <p>Selecione um estudante para consultar dados, responsÃƒÂ¡veis, documentos e histÃƒÂ³rico de turmas.</p>
            </div>
          ) : detailLoading ? (
            <p className={styles.empty}>Carregando ficha individual...</p>
          ) : detail ? (
            <>
              <div className={styles.detailHeader}>
                <div>
                  <p className={styles.eyebrow}>FICHA DO ESTUDANTE</p>
                  <h2 id="student-detail-title">{detail.student.fullName}</h2>
                  {detail.student.preferredName && <p>Nome de preferÃƒÂªncia: {detail.student.preferredName}</p>}
                </div>
                <span className={detail.student.recordStatus === "active" ? styles.goodTag : styles.status}>
                  {STATUS_LABELS[detail.student.recordStatus] ?? detail.student.recordStatus}
                </span>
              </div>

              <div className={styles.identityGrid}>
                <div><span>MatrÃƒÂ­cula</span><strong>{detail.student.registrationNumber ?? "NÃƒÂ£o informada"}</strong></div>
                <div><span>Nascimento</span><strong>{formatDate(detail.student.birthDate)}</strong></div>
                <div><span>Ingresso</span><strong>{formatDate(detail.student.enrolledAt)}</strong></div>
                <div><span>SaÃƒÂ­da</span><strong>{formatDate(detail.student.leftAt)}</strong></div>
              </div>

              <section className={styles.subsection}>
                <div className={styles.subsectionHeading}>
                  <h3>Turma atual</h3>
                  {detail.student.currentClass && <span className={styles.goodTag}>VÃƒÂ­nculo ativo</span>}
                </div>
                {detail.student.currentClass ? (
                  <p className={styles.currentClass}>
                    <strong>{detail.student.currentClass.name}{detail.student.currentClass.section ? ` Ã‚Â· ${detail.student.currentClass.section}` : ""}</strong>
                    <span>{SHIFT_LABELS[detail.student.currentClass.shift] ?? detail.student.currentClass.shift} Ã‚Â· Ano {detail.student.currentClass.academicYearLabel}</span>
                  </p>
                ) : (
                  <p className={styles.muted}>Este estudante nÃƒÂ£o possui turma atual. A Secretaria deve reconciliar o vÃƒÂ­nculo acadÃƒÂªmico antes de uma movimentaÃƒÂ§ÃƒÂ£o.</p>
                )}
              </section>

              <StudentRecordManagement
                schoolSlug={schoolSlug}
                student={detail.student}
                guardians={detail.guardians}
                onSaved={async () => {
                  await Promise.all([loadStudents(), openStudent(detail.student.id)]);
                }}
              />
              <section className={styles.subsection}>
                <h3>Documentos do estudante</h3>
                {detail.documents.length === 0 ? (
                  <p className={styles.muted}>Nenhum documento anexado ÃƒÂ  ficha do estudante.</p>
                ) : (
                  <div className={styles.documentList}>
                    {detail.documents.map((document) => (
                      <div className={styles.documentItem} key={document.id}>
                        <span>
                          <strong>{DOCUMENT_LABELS[document.documentType] ?? document.documentType}</strong>
                          <small>{document.originalFileName}</small>
                          {document.reviewReason && <small className={styles.reviewReason}>{document.reviewReason}</small>}
                        </span>
                        <div className={styles.documentMeta}>
                          <span className={document.status === "verified" ? styles.goodTag : styles.status}>
                            {DOCUMENT_STATUS_LABELS[document.status] ?? document.status}
                          </span>
                          {document.status !== "pending_upload" && (
                            <a
                              className={styles.documentLink}
                              href={`${baseUrl}/${detail.student.id}/documents/${document.id}`}
                              target="_blank"
                              rel="noreferrer"
                            >
                              Abrir
                            </a>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>

              <section className={styles.subsection}>
                <div className={styles.subsectionHeading}>
                  <h3>HistÃƒÂ³rico de turmas</h3>
                  <span className={styles.counter}>{detail.classHistory.length} vÃƒÂ­nculo(s)</span>
                </div>
                {detail.classHistory.length === 0 ? (
                  <p className={styles.muted}>Nenhum vÃƒÂ­nculo histÃƒÂ³rico registrado.</p>
                ) : (
                  <div className={styles.historyList}>
                    {detail.classHistory.map((item) => (
                      <article className={styles.historyItem} key={item.id}>
                        <span className={styles.historyMarker} />
                        <div className={styles.historyContent}>
                          <div className={styles.guardianTop}>
                            <strong>{item.className}{item.section ? ` Ã‚Â· ${item.section}` : ""}</strong>
                            <span className={item.status === "active" ? styles.goodTag : styles.status}>
                              {item.status === "active" ? "Atual" : item.status === "transferred" ? "Movido" : item.status}
                            </span>
                          </div>
                          <p>{SHIFT_LABELS[item.shift] ?? item.shift} Ã‚Â· Ano {item.academicYearLabel}</p>
                          <small>{formatDate(item.startsOn)} a {formatDate(item.endsOn)}</small>
                          {(item.changeReason || item.endReason) && (
                            <small>Motivo: {REASON_LABELS[item.changeReason ?? item.endReason ?? ""] ?? item.changeReason ?? item.endReason}</small>
                          )}
                        </div>
                      </article>
                    ))}
                  </div>
                )}
              </section>

              {detail.student.recordStatus === "active" && detail.student.currentClass && (
                <section className={styles.transferPanel}>
                  <div>
                    <p className={styles.eyebrow}>MOVIMENTAÃƒâ€¡ÃƒÆ’O ACADÃƒÅ MICA</p>
                    <h3>Transferir de turma</h3>
                    <p>A turma anterior serÃƒÂ¡ encerrada no dia anterior ÃƒÂ  nova data. O histÃƒÂ³rico permanece no cadastro do estudante.</p>
                  </div>
                  <form className={styles.transferForm} onSubmit={transferStudent}>
                    <label>
                      <span>Data efetiva</span>
                      <input type="date" value={effectiveOn} onChange={(event) => setEffectiveOn(event.target.value)} required />
                    </label>
                    <label>
                      <span>Turma de destino</span>
                      <select value={targetClassId} onChange={(event) => setTargetClassId(event.target.value)} required disabled={optionsLoading}>
                        <option value="">{optionsLoading ? "Carregando turmas..." : "Selecione uma turma"}</option>
                        {classOptions.map((option) => (
                          <option key={option.id} value={option.id} disabled={option.full}>
                            {option.name}{option.section ? ` Ã‚Â· ${option.section}` : ""} Ã‚Â· {SHIFT_LABELS[option.shift] ?? option.shift} Ã‚Â· {option.academicYearLabel}
                            {option.capacity === null ? ` Ã‚Â· ${option.occupied} ocupadas` : ` Ã‚Â· ${option.availableSpots} vaga(s)`}
                            {option.full ? " Ã‚Â· LOTADA" : ""}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label>
                      <span>Motivo</span>
                      <select value={reason} onChange={(event) => setReason(event.target.value)}>
                        <option value="reclassification">ReclassificaÃƒÂ§ÃƒÂ£o</option>
                        <option value="promotion">PromoÃƒÂ§ÃƒÂ£o</option>
                        <option value="capacity_change">AdequaÃƒÂ§ÃƒÂ£o de capacidade</option>
                        <option value="administrative_correction">CorreÃƒÂ§ÃƒÂ£o administrativa</option>
                        <option value="other">Outro motivo</option>
                      </select>
                    </label>
                    {selectedOption && (
                      <p className={selectedOption.full ? styles.warning : styles.muted}>
                        {selectedOption.educationStageName} Ã‚Â· {selectedOption.occupied}
                        {selectedOption.capacity === null ? " estudante(s), sem limite cadastrado" : ` de ${selectedOption.capacity} estudante(s) Ã‚Â· ${selectedOption.availableSpots} vaga(s) disponÃƒÂ­veis na data escolhida`}
                      </p>
                    )}
                    {classOptions.length === 0 && !optionsLoading && (
                      <p className={styles.warning}>NÃƒÂ£o hÃƒÂ¡ turmas compatÃƒÂ­veis em anos letivos abertos para a data escolhida.</p>
                    )}
                    <button className={styles.primaryButton} type="submit" disabled={
                      transferring || optionsLoading || !selectedOption || selectedOption.full || !targetClassId
                    }>
                      {transferring ? "Registrando movimentaÃƒÂ§ÃƒÂ£o..." : "Confirmar transferÃƒÂªncia de turma"}
                    </button>
                  </form>
                </section>
              )}
            </>
          ) : (
            <p className={styles.empty}>NÃƒÂ£o foi possÃƒÂ­vel abrir esta ficha.</p>
          )}
        </section>
      </div>
    </main>
  );
}
