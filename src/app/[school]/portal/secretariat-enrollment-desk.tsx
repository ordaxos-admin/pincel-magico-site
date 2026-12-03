"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import styles from "./secretariat-enrollment-desk.module.css";

type EnrollmentStatus =
  | "pre_enrollment"
  | "under_review"
  | "awaiting_documents"
  | "documents_review"
  | "approved"
  | "confirmed"
  | "waitlisted"
  | "rejected"
  | "cancelled"
  | "withdrawn";

type Enrollment = {
  id: string;
  protocolNumber: string;
  applicantFullName: string;
  applicantBirthDate: string | null;
  educationStageId: string;
  academicYearId: string;
  requestedClassId: string | null;
  studentId: string | null;
  status: EnrollmentStatus;
  requestedAt: string;
  reviewedAt: string | null;
  confirmedAt: string | null;
};

type EnrollmentDocument = {
  id: string;
  documentType: string;
  originalFileName: string;
  status: string;
  uploadedAt: string | null;
  reviewedAt: string | null;
  reviewReason: string | null;
};

type EnrollmentContact = {
  contactId: string;
  fullName: string;
  email: string | null;
  phone: string | null;
  relationship: string;
  isLegalResponsible: boolean;
  isActive: boolean;
  isFinancialResponsible: boolean;
  isPrimary: boolean;
};

type EnrollmentDetail = {
  enrollment: Enrollment;
  documents: EnrollmentDocument[];
  contacts: EnrollmentContact[];
};

type EnrollmentClass = {
  id: string;
  name: string;
  section: string;
  shift: string;
  room: string | null;
  capacity: number | null;
  occupied: number;
  availableSpots: number | null;
  full: boolean;
};

type EnrollmentDocumentRejectionReason =
  | "illegible"
  | "wrong_document"
  | "expired"
  | "incomplete"
  | "other";

type DocumentType =
  | "birth_certificate"
  | "identity_document"
  | "proof_of_address"
  | "health_record"
  | "enrollment_form"
  | "student_photo"
  | "transfer_record"
  | "other";

type PolicyState = {
  configured: boolean;
  requiredDocumentTypes: DocumentType[];
  availableDocumentTypes: DocumentType[];
};

type ApiError = Error & { code?: string };

const DOCUMENT_LABELS: Record<DocumentType, string> = {
  birth_certificate: "Certidão de nascimento",
  identity_document: "Documento de identificação",
  proof_of_address: "Comprovante de residência",
  health_record: "Carteira de saúde / vacinação",
  enrollment_form: "Ficha de matrícula",
  student_photo: "Foto do estudante",
  transfer_record: "Histórico / transferência",
  other: "Outro documento",
};

const STATUS_LABELS: Record<EnrollmentStatus, string> = {
  pre_enrollment: "Pré-matrícula",
  under_review: "Em análise",
  awaiting_documents: "Aguardando documentos",
  documents_review: "Documentos em conferência",
  approved: "Aprovada",
  confirmed: "Confirmada",
  waitlisted: "Lista de espera",
  rejected: "Rejeitada",
  cancelled: "Cancelada",
  withdrawn: "Desistência",
};

const DOCUMENT_STATUS_LABELS: Record<string, string> = {
  pending_upload: "Aguardando envio",
  received: "Recebido",
  verified: "Verificado",
  rejected: "Rejeitado",
  archived: "Arquivado",
};

const SHIFT_LABELS: Record<string, string> = {
  morning: "Matutino",
  afternoon: "Vespertino",
  evening: "Noturno",
  full_time: "Integral",
  custom: "Personalizado",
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
    const message =
      payload && typeof payload === "object" && "error" in payload &&
      typeof payload.error === "string"
        ? payload.error
        : "Não foi possível concluir a solicitação.";
    const error = new Error(message) as ApiError;
    if (payload && typeof payload === "object" && "code" in payload &&
        typeof payload.code === "string") {
      error.code = payload.code;
    }
    throw error;
  }

  return payload as T;
}

function formatDate(value: string | null): string {
  if (!value) return "Não informado";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "Não informado" : date.toLocaleDateString("pt-BR");
}

function classLabel(item: EnrollmentClass): string {
  const section = item.section ? ` · ${item.section}` : "";
  const room = item.room ? ` · Sala ${item.room}` : "";
  return `${item.name}${section} · ${SHIFT_LABELS[item.shift] ?? item.shift}${room}`;
}

export default function SecretariatEnrollmentDesk({
  schoolSlug,
  canManagePolicy,
}: {
  schoolSlug: string;
  canManagePolicy: boolean;
}) {
  const [queue, setQueue] = useState<Enrollment[]>([]);
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("open");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detail, setDetail] = useState<EnrollmentDetail | null>(null);
  const [classes, setClasses] = useState<EnrollmentClass[]>([]);
  const [selectedClassId, setSelectedClassId] = useState("");
  const [startsOn, setStartsOn] = useState("");
  const [rejectReason, setRejectReason] = useState<EnrollmentDocumentRejectionReason>("illegible");
  const [policy, setPolicy] = useState<PolicyState | null>(null);
  const [draftRequiredTypes, setDraftRequiredTypes] = useState<DocumentType[]>([]);
  const [queueLoading, setQueueLoading] = useState(true);
  const [detailLoading, setDetailLoading] = useState(false);
  const [policySaving, setPolicySaving] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [notice, setNotice] = useState("");

  const queueUrl = `/${schoolSlug}/api/enrollments`;
  const requirementsUrl = `/${schoolSlug}/api/enrollments/requirements`;

  const loadQueue = useCallback(async () => {
    setQueueLoading(true);
    setErrorMessage("");
    try {
      const suffix = statusFilter === "open" ? "" : `?status=${encodeURIComponent(statusFilter)}`;
      const result = await requestJson<{ enrollments: Enrollment[] }>(queueUrl + suffix);
      setQueue(result.enrollments);
    } catch (error) {
      setQueue([]);
      setErrorMessage((error as Error).message);
    } finally {
      setQueueLoading(false);
    }
  }, [queueUrl, statusFilter]);

  const loadPolicy = useCallback(async () => {
    try {
      const result = await requestJson<PolicyState>(requirementsUrl);
      setPolicy(result);
      setDraftRequiredTypes(result.requiredDocumentTypes);
    } catch (error) {
      setPolicy(null);
      if ((error as ApiError).code !== "supabase_not_configured") {
        setErrorMessage((error as Error).message);
      }
    }
  }, [requirementsUrl]);

  const openEnrollment = useCallback(async (id: string) => {
    setSelectedId(id);
    setDetail(null);
    setClasses([]);
    setSelectedClassId("");
    setStartsOn("");
    setNotice("");
    setErrorMessage("");
    setDetailLoading(true);

    try {
      const [nextDetail, nextClasses] = await Promise.all([
        requestJson<EnrollmentDetail>(`${queueUrl}/${id}`),
        requestJson<{ classes: EnrollmentClass[] }>(`${queueUrl}/${id}/classes`),
      ]);
      setDetail(nextDetail);
      setClasses(nextClasses.classes);
      const requested = nextDetail.enrollment.requestedClassId;
      const suggested = nextClasses.classes.find((item) => item.id === requested && !item.full);
      const firstAvailable = nextClasses.classes.find((item) => !item.full);
      setSelectedClassId(suggested?.id ?? firstAvailable?.id ?? "");
    } catch (error) {
      setErrorMessage((error as Error).message);
    } finally {
      setDetailLoading(false);
    }
  }, [queueUrl]);

  useEffect(() => {
    void loadQueue();
    void loadPolicy();
  }, [loadQueue, loadPolicy]);

  const visibleQueue = useMemo(() => {
    const normalized = query.trim().toLocaleLowerCase("pt-BR");
    if (!normalized) return queue;
    return queue.filter((item) =>
      item.applicantFullName.toLocaleLowerCase("pt-BR").includes(normalized) ||
      item.protocolNumber.toLocaleLowerCase("pt-BR").includes(normalized),
    );
  }, [queue, query]);

  const selectedClass = classes.find((item) => item.id === selectedClassId) ?? null;
  const verifiedRequired = new Set(
    detail?.documents.filter((document) => document.status === "verified")
      .map((document) => document.documentType) ?? [],
  );
  const missingRequired = policy?.configured
    ? policy.requiredDocumentTypes.filter((type) => !verifiedRequired.has(type))
    : [];
  const hasLegalGuardian = Boolean(detail?.contacts.some((contact) => contact.isLegalResponsible && contact.isActive));
  const statusCanConfirm = detail?.enrollment.status === "approved" ||
    detail?.enrollment.status === "documents_review";
  const canConfirm = Boolean(
    detail &&
    policy?.configured &&
    statusCanConfirm &&
    missingRequired.length === 0 &&
    hasLegalGuardian &&
    selectedClass &&
    !selectedClass.full &&
    !confirming,
  );

  async function savePolicy() {
    setPolicySaving(true);
    setErrorMessage("");
    setNotice("");
    try {
      const saved = await requestJson<PolicyState>(requirementsUrl, {
        method: "PUT",
        body: JSON.stringify({ requiredDocumentTypes: draftRequiredTypes }),
      });
      setPolicy((current) => current
        ? { ...current, ...saved }
        : { ...saved, availableDocumentTypes: Object.keys(DOCUMENT_LABELS) as DocumentType[] });
      setDraftRequiredTypes(saved.requiredDocumentTypes);
      setNotice("Política documental salva.");
    } catch (error) {
      setErrorMessage((error as Error).message);
    } finally {
      setPolicySaving(false);
    }
  }

  function toggleRequiredType(type: DocumentType) {
    setDraftRequiredTypes((current) =>
      current.includes(type)
        ? current.filter((item) => item !== type)
        : [...current, type],
    );
  }

  async function reviewDocument(
    documentId: string,
    decision: "verified" | "rejected",
  ) {
    if (!detail) return;
    const enrollmentId = detail.enrollment.id;
    setErrorMessage("");
    setNotice("");
    try {
      await requestJson<{ reviewed: boolean; decision: string }>(
        `${queueUrl}/${enrollmentId}/documents/${documentId}`,
        {
          method: "POST",
          body: JSON.stringify({
            decision,
            ...(decision === "rejected" ? { reason: rejectReason } : {}),
          }),
        },
      );
      await openEnrollment(enrollmentId);
      setNotice(
        decision === "verified"
          ? "Documento marcado como verificado."
          : "Documento rejeitado. A família deverá enviar uma nova versão.",
      );
    } catch (error) {
      setErrorMessage((error as Error).message);
    }
  }

  async function confirmEnrollment() {
    if (!detail || !selectedClass || !canConfirm) return;
    setConfirming(true);
    setErrorMessage("");
    setNotice("");
    try {
      await requestJson<{ studentId: string }>(queueUrl, {
        method: "POST",
        body: JSON.stringify({
          action: "confirm",
          enrollmentId: detail.enrollment.id,
          classId: selectedClass.id,
          ...(startsOn ? { startsOn } : {}),
        }),
      });
      setNotice(`Matrícula ${detail.enrollment.protocolNumber} confirmada. Cadastro do estudante e vínculo de turma registrados.`);
      setSelectedId(null);
      setDetail(null);
      setClasses([]);
      setSelectedClassId("");
      await loadQueue();
    } catch (error) {
      setErrorMessage((error as Error).message);
    } finally {
      setConfirming(false);
    }
  }

  const currentCount = queue.length;
  const approvedCount = queue.filter((item) => item.status === "approved").length;
  const awaitingCount = queue.filter((item) =>
    item.status === "awaiting_documents" || item.status === "documents_review",
  ).length;

  return (
    <main className={styles.page}>
      <div className={styles.header}>
        <div>
          <p className={styles.eyebrow}>CENTRO EDUCACIONAL PINCEL MÁGICO · SECRETARIA</p>
          <h1>Central de matrículas</h1>
          <p className={styles.subtitle}>
            Acompanhe solicitações, confira documentos e conclua a matrícula na turma correta.
          </p>
        </div>
        <button className={styles.secondaryButton} type="button" onClick={() => {
          void loadQueue();
          void loadPolicy();
          if (selectedId) void openEnrollment(selectedId);
        }} disabled={queueLoading || detailLoading}>
          Atualizar dados
        </button>
      </div>

      {errorMessage && (
        <div className={styles.error} role="alert">
          <strong>Não foi possível concluir.</strong> {errorMessage}
        </div>
      )}
      {notice && <div className={styles.notice} role="status">{notice}</div>}

      <div className={styles.metrics}>
        <div className={styles.metric}>
          <span>Na fila exibida</span>
          <strong>{currentCount}</strong>
        </div>
        <div className={styles.metric}>
          <span>Aguardando documentos</span>
          <strong>{awaitingCount}</strong>
        </div>
        <div className={styles.metric}>
          <span>Aprovadas para matrícula</span>
          <strong>{approvedCount}</strong>
        </div>
      </div>

      <div className={styles.workspace}>
        <section className={styles.queuePanel} aria-labelledby="queue-title">
          <div className={styles.panelHeading}>
            <div>
              <h2 id="queue-title">Fila de atendimento</h2>
              <p>Solicitações reais registradas no banco oficial.</p>
            </div>
            <label className={styles.filterLabel}>
              <span>Estado</span>
              <select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}>
                <option value="open">Em andamento</option>
                <option value="pre_enrollment,under_review,awaiting_documents,documents_review,approved,waitlisted">
                  Todos os estados em andamento
                </option>
                <option value="approved">Aprovadas</option>
                <option value="documents_review">Conferência documental</option>
                <option value="awaiting_documents">Aguardando documentos</option>
                <option value="waitlisted">Lista de espera</option>
              </select>
            </label>
          </div>
          <input
            className={styles.search}
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Buscar por estudante ou protocolo"
            aria-label="Buscar por estudante ou protocolo"
          />
          {queueLoading ? (
            <p className={styles.empty}>Carregando fila...</p>
          ) : visibleQueue.length === 0 ? (
            <p className={styles.empty}>Nenhuma matrícula encontrada para este filtro.</p>
          ) : (
            <div className={styles.queueList}>
              {visibleQueue.map((item) => (
                <button
                  type="button"
                  key={item.id}
                  className={`${styles.queueItem} ${selectedId === item.id ? styles.queueItemSelected : ""}`}
                  onClick={() => void openEnrollment(item.id)}
                >
                  <span className={styles.queueItemTop}>
                    <strong>{item.applicantFullName}</strong>
                    <span className={styles.status}>{STATUS_LABELS[item.status] ?? item.status}</span>
                  </span>
                  <span className={styles.queueItemMeta}>
                    Protocolo {item.protocolNumber} · Recebida em {formatDate(item.requestedAt)}
                  </span>
                </button>
              ))}
            </div>
          )}
        </section>

        <section className={styles.detailPanel} aria-labelledby="detail-title">
          {!selectedId ? (
            <div className={styles.emptyDetail}>
              <span className={styles.emptyIcon}>▤</span>
              <h2 id="detail-title">Detalhes da matrícula</h2>
              <p>Selecione uma solicitação na fila para conferir dados, documentos, responsáveis e vaga.</p>
            </div>
          ) : detailLoading ? (
            <p className={styles.empty}>Carregando detalhes e turmas compatíveis...</p>
          ) : detail ? (
            <>
              <div className={styles.panelHeading}>
                <div>
                  <p className={styles.eyebrow}>PROTOCOLO {detail.enrollment.protocolNumber}</p>
                  <h2 id="detail-title">{detail.enrollment.applicantFullName}</h2>
                  <p>Nascimento: {formatDate(detail.enrollment.applicantBirthDate)}</p>
                </div>
                <span className={styles.statusLarge}>
                  {STATUS_LABELS[detail.enrollment.status] ?? detail.enrollment.status}
                </span>
              </div>

              <div className={styles.detailGrid}>
                <div>
                  <h3>Documentação</h3>
                  {detail.documents.length === 0 ? (
                    <p className={styles.muted}>Nenhum documento registrado.</p>
                  ) : (
                    <ul className={styles.documentList}>
                      {detail.documents.map((document) => (
                        <li key={document.id}>
                          <div className={styles.documentMain}>
                            <span>
                              <strong>{DOCUMENT_LABELS[document.documentType as DocumentType] ?? document.documentType}</strong>
                              <small>{document.originalFileName}</small>
                              {document.reviewReason && <small className={styles.reviewReason}>{document.reviewReason}</small>}
                            </span>
                            <div className={styles.documentActions}>
                              {document.status !== "pending_upload" && (
                                <a
                                  className={styles.documentLink}
                                  href={`${queueUrl}/${detail.enrollment.id}/documents/${document.id}`}
                                  target="_blank"
                                  rel="noreferrer"
                                >
                                  Abrir arquivo
                                </a>
                              )}
                              {document.status === "received" && (
                                <>
                                  <button
                                    type="button"
                                    className={styles.reviewButton}
                                    onClick={() => void reviewDocument(document.id, "verified")}
                                  >
                                    Verificar
                                  </button>
                                  <select
                                    className={styles.reasonSelect}
                                    value={rejectReason}
                                    onChange={(event) => setRejectReason(event.target.value as EnrollmentDocumentRejectionReason)}
                                    aria-label="Motivo da rejeição documental"
                                  >
                                    <option value="illegible">Ilegível</option>
                                    <option value="wrong_document">Documento incorreto</option>
                                    <option value="expired">Expirado</option>
                                    <option value="incomplete">Incompleto</option>
                                    <option value="other">Outro motivo</option>
                                  </select>
                                  <button
                                    type="button"
                                    className={styles.rejectButton}
                                    onClick={() => void reviewDocument(document.id, "rejected")}
                                  >
                                    Rejeitar
                                  </button>
                                </>
                              )}
                              <span className={document.status === "verified" ? styles.goodTag : styles.status}>
                                {DOCUMENT_STATUS_LABELS[document.status] ?? document.status}
                              </span>
                            </div>
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                <div>
                  <h3>Responsáveis vinculados</h3>
                  {detail.contacts.length === 0 ? (
                    <p className={styles.muted}>Nenhum responsável vinculado a esta solicitação.</p>
                  ) : (
                    <ul className={styles.contactList}>
                      {detail.contacts.map((contact) => (
                        <li key={contact.contactId}>
                          <strong>{contact.fullName}</strong>
                          <span>{contact.relationship}</span>
                          {contact.email && <small>{contact.email}</small>}
                          {contact.phone && <small>{contact.phone}</small>}
                          <div className={styles.tags}>
                            {contact.isLegalResponsible && <span className={contact.isActive ? styles.goodTag : styles.status}>{contact.isActive ? "Responsável legal ativo" : "Responsável legal inativo"}</span>}
                            {contact.isFinancialResponsible && <span className={styles.status}>Financeiro</span>}
                            {contact.isPrimary && <span className={styles.status}>Principal</span>}
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>

              <div className={styles.confirmationBox}>
                <div className={styles.panelHeading}>
                  <div>
                    <h3>Alocação de turma</h3>
                    <p>Somente turmas ativas da mesma etapa e ano letivo são listadas.</p>
                  </div>
                </div>
                {classes.length === 0 ? (
                  <p className={styles.warning}>Nenhuma turma ativa compatível. A Direção precisa configurar o ano letivo e as turmas antes de confirmar.</p>
                ) : (
                  <>
                    <label className={styles.formField}>
                      <span>Turma de destino</span>
                      <select value={selectedClassId} onChange={(event) => setSelectedClassId(event.target.value)}>
                        <option value="">Selecione a turma</option>
                        {classes.map((item) => (
                          <option value={item.id} key={item.id} disabled={item.full}>
                            {classLabel(item)} · {item.capacity === null ? `${item.occupied} matriculados` : `${item.availableSpots} vaga(s) disponível(is)`}
                            {item.full ? " · LOTADA" : ""}
                          </option>
                        ))}
                      </select>
                    </label>
                    {selectedClass && (
                      <p className={selectedClass.full ? styles.warning : styles.muted}>
                        Ocupação: {selectedClass.occupied}
                        {selectedClass.capacity === null ? " · Capacidade não limitada" : ` de ${selectedClass.capacity} · ${selectedClass.availableSpots} vaga(s) disponível(is)`}
                      </p>
                    )}
                    <label className={styles.formField}>
                      <span>Data de início (opcional; padrão do ano letivo)</span>
                      <input type="date" value={startsOn} onChange={(event) => setStartsOn(event.target.value)} />
                    </label>
                  </>
                )}

                {!policy?.configured && (
                  <p className={styles.warning}>
                    A política de documentos obrigatórios ainda não foi configurada pela Direção. A confirmação fica bloqueada até essa decisão.
                  </p>
                )}
                {policy?.configured && missingRequired.length > 0 && (
                  <p className={styles.warning}>
                    Faltam documentos obrigatórios verificados: {missingRequired.map((type) => DOCUMENT_LABELS[type]).join(", ")}.
                  </p>
                )}
                {!hasLegalGuardian && (
                  <p className={styles.warning}>É necessário vincular pelo menos um responsável legal ativo. Verifique se o contato está ativo no cadastro.</p>
                )}
                {!statusCanConfirm && (
                  <p className={styles.warning}>A matrícula precisa estar aprovada ou em conferência documental para ser confirmada.</p>
                )}

                <button
                  type="button"
                  className={styles.primaryButton}
                  onClick={() => void confirmEnrollment()}
                  disabled={!canConfirm}
                >
                  {confirming ? "Confirmando..." : "Confirmar matrícula e criar vínculo"}
                </button>
                <p className={styles.finePrint}>
                  A confirmação é transacional: cria ou atualiza o cadastro do estudante, vincula responsáveis, transfere apenas documentos verificados e registra a turma com histórico.
                </p>
              </div>
            </>
          ) : (
            <p className={styles.empty}>Não foi possível abrir esta matrícula.</p>
          )}
        </section>
      </div>

      <section className={styles.policyPanel} aria-labelledby="policy-title">
        <div>
          <p className={styles.eyebrow}>CONFIGURAÇÃO INSTITUCIONAL</p>
          <h2 id="policy-title">Documentos obrigatórios para matrícula</h2>
          <p>Esta regra é definida pela Direção e aplicada pelo banco na confirmação de cada matrícula.</p>
          {!policy?.configured && (
            <p className={styles.warning}>Política ainda não configurada. Nenhuma matrícula pode ser confirmada sem essa decisão explícita.</p>
          )}
        </div>
        {policy ? (
          <div className={styles.policyOptions}>
            {policy.availableDocumentTypes.map((type) => (
              <label key={type} className={styles.checkboxOption}>
                <input
                  type="checkbox"
                  checked={draftRequiredTypes.includes(type)}
                  disabled={!canManagePolicy || policySaving}
                  onChange={() => toggleRequiredType(type)}
                />
                <span>{DOCUMENT_LABELS[type] ?? type}</span>
              </label>
            ))}
          </div>
        ) : (
          <p className={styles.muted}>A configuração será carregada quando a base oficial estiver disponível.</p>
        )}
        {canManagePolicy && policy && (
          <div className={styles.policyActions}>
            <span>{draftRequiredTypes.length} documento(s) selecionado(s)</span>
            <button
              type="button"
              className={styles.secondaryButton}
              onClick={() => void savePolicy()}
              disabled={policySaving || !policy.availableDocumentTypes}
            >
              {policySaving ? "Salvando..." : "Salvar política da Direção"}
            </button>
          </div>
        )}
        {!canManagePolicy && policy && (
          <p className={styles.finePrint}>A Secretaria pode consultar a política. Apenas a Direção pode alterá-la.</p>
        )}
      </section>
    </main>
  );
}
