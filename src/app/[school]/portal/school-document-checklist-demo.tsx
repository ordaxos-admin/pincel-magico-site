"use client";

import { useState } from "react";
import { useDemoViewerStudentId } from "../demo-viewer";
import styles from "@/components/portal/ui.module.css";
import StatusPill from "@/components/portal/status-pill";
import { filterSchoolAuditEvents } from "@/lib/school-audit-log.mjs";
import { canReadDemoSchoolDocument } from "@/lib/school-document-checklist.mjs";
import type { SchoolAuditEvent, SchoolDemoDocument, SchoolRole, SchoolStudent } from "@/lib/school-domain";
import { SCHOOL_PROFILE } from "@/lib/school-profile";

type DocumentAction = "deliver" | "verify" | "request_correction";
type Props = {
  role: SchoolRole;
  documents: readonly SchoolDemoDocument[];
  students: readonly SchoolStudent[];
  auditEvents: readonly SchoolAuditEvent[];
  actionPending: string | null;
  onAction: (documentId: string, action: DocumentAction, reasonCode?: string) => void;
};

const DOCUMENT_LABELS = {
  birth_certificate: "Certidão de nascimento",
  identity_document: "Documento de identificação",
  proof_of_address: "Comprovante de residência",
  health_record: "Carteira de saúde / vacinação",
} as const;
const STATUS_LABELS = {
  pending: "Pendente",
  received: "Entrega registrada",
  verified: "Conferido",
  correction_requested: "Correção solicitada",
} as const;
const REASON_LABELS = {
  illegible: "Documento ilegível.",
  wrong_document: "Documento incorreto.",
  expired: "Documento expirado.",
  incomplete: "Documento incompleto ou informação pendente.",
  other: "A Secretaria solicitou outra correção.",
} as const;

export default function SchoolDocumentChecklistDemo({
  role, documents, students, auditEvents, actionPending, onAction,
}: Props) {
  const [correctionReason, setCorrectionReason] = useState("incomplete");
  const guardianMode = role === "guardian";
  const [viewerStudentId] = useDemoViewerStudentId();
  const actor = {
    userId: guardianMode ? "responsavel-demo" : role === "school_admin" ? "direcao-demo" : "secretaria-demo",
    role,
    status: "active",
    schoolSlug: SCHOOL_PROFILE.slug,
    linkedStudentIds: guardianMode ? [viewerStudentId] : [],
    studentProfileIds: [],
  };
  const visibleDocuments = documents.filter((item) => canReadDemoSchoolDocument(item, actor));
  const counts = {
    pending: visibleDocuments.filter((item) => item.status === "pending").length,
    received: visibleDocuments.filter((item) => item.status === "received").length,
    verified: visibleDocuments.filter((item) => item.status === "verified").length,
    corrections: visibleDocuments.filter((item) => item.status === "correction_requested").length,
  };

  return <>
    <section className={styles.panel}>
      <div className={styles.panelHead}>
        <div>
          <h3>{guardianMode ? "Documentos de " + (students.find((item) => item.id === viewerStudentId)?.name ?? "estudante") : "Documentos dos estudantes"}</h3>
          <p>{guardianMode ? "Checklist da estudante vinculada à sua família." : "Entregas, conferência, correções e histórico por estudante."}</p>
        </div>
        <StatusPill status="Demonstração local" />
      </div>
      <div className={styles.stats}>
        <article><span>Pendentes</span><strong>{counts.pending}</strong><small>Aguardando entrega</small></article>
        <article><span>Entregues</span><strong>{counts.received}</strong><small>Aguardando conferência</small></article>
        <article><span>Conferidos</span><strong>{counts.verified}</strong><small>Sem pendência</small></article>
        <article><span>Correções</span><strong>{counts.corrections}</strong><small>Precisam de nova entrega</small></article>
      </div>
      <p className={styles.muted}>
        Simulação local: o checklist registra somente tipo, situação, datas e histórico. Nenhum arquivo é enviado, armazenado ou apresentado como documento real.
      </p>
      {!guardianMode && (role === "school_admin" || role === "secretary") && (
        <label className={styles.field}>
          Motivo padrão para solicitar correção
          <select value={correctionReason} onChange={(event) => setCorrectionReason(event.target.value)}>
            <option value="illegible">Ilegível</option>
            <option value="wrong_document">Documento incorreto</option>
            <option value="expired">Expirado</option>
            <option value="incomplete">Incompleto</option>
            <option value="other">Outro motivo</option>
          </select>
        </label>
      )}
    </section>
    <section className={styles.panel}>
      <div className={styles.messageList}>
        {visibleDocuments.map((item) => {
          const student = students.find((candidate) => candidate.id === item.studentId);
          const history = filterSchoolAuditEvents(auditEvents, actor, {
            entityType: "document",
            studentId: item.studentId,
          }).filter((event) => event.entityId === item.id);
          return (
            <article key={item.id}>
              <strong>{DOCUMENT_LABELS[item.documentType]}</strong>
              <span>{student?.name ?? "Estudante não localizado"} · {student?.className ?? "Turma não informada"} · Checklist demonstrativo</span>
              <p><StatusPill status={STATUS_LABELS[item.status]} /></p>
              {guardianMode && ["pending", "correction_requested"].includes(item.status) && (
                <button
                  type="button"
                  className={styles.smallButton}
                  disabled={actionPending !== null}
                  onClick={() => onAction(item.id, "deliver")}
                >
                  {item.status === "correction_requested" ? "Registrar nova entrega demonstrativa" : "Registrar entrega presencial (demonstração)"}
                </button>
              )}
              {!guardianMode && (role === "school_admin" || role === "secretary") && item.status === "received" && (
                <div className={styles.replyActions}>
                  <button type="button" className={styles.smallButton} disabled={actionPending !== null} onClick={() => onAction(item.id, "verify")}>Conferir e aprovar</button>
                  <button type="button" className={styles.secondaryButton} disabled={actionPending !== null} onClick={() => onAction(item.id, "request_correction", correctionReason)}>Solicitar correção</button>
                </div>
              )}
              {item.status === "correction_requested" && item.reasonCode && (
                <p className={styles.muted}>Pendência: {REASON_LABELS[item.reasonCode]}</p>
              )}
              <div className={styles.messageReply}>
                <strong>Histórico do documento</strong>
                {history.length === 0 ? (
                  <span>Checklist criado em {new Date(item.createdAt).toLocaleString("pt-BR")}. Ainda não há movimentações.</span>
                ) : history.map((event) => (
                  <span key={event.id}>
                    {event.eventType === "document.registered" ? "Entrega registrada para conferência" :
                      event.metadata.status === "verified" ? "Documento conferido e aprovado" :
                        "Correção solicitada"}
                    {" · "}{event.actorRole === "guardian" ? "Responsável" : event.actorRole === "school_admin" ? "Direção" : "Secretaria"}
                    {" · "}{new Date(event.occurredAt).toLocaleString("pt-BR")}
                  </span>
                ))}
              </div>
            </article>
          );
        })}
        {visibleDocuments.length === 0 && <p className={styles.empty}>Nenhum documento demonstrativo vinculado a este perfil.</p>}
      </div>
      <p className={styles.muted}>Ações de conferência são registradas em uma trilha local encadeada. O fluxo não substitui o envio e o armazenamento privado previstos para a integração oficial.</p>
    </section>
  </>;
}
