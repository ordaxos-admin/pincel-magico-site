"use client";

import { useEffect, useState } from "react";
import styles from "./student-record-management.module.css";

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

type Student = {
  id: string;
  fullName: string;
  preferredName: string | null;
  birthDate: string | null;
  recordStatus: string;
  leftAt: string | null;
};

async function sendJson<T>(url: string, method: string, body: unknown): Promise<T> {
  const response = await fetch(url, {
    method,
    cache: "no-store",
    headers: { Accept: "application/json", "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const payload: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const message = payload && typeof payload === "object" && "error" in payload && typeof payload.error === "string"
      ? payload.error
      : "Não foi possível concluir a operação.";
    throw new Error(message);
  }
  return payload as T;
}

function todayLocal(): string {
  const now = new Date();
  return [now.getFullYear(), String(now.getMonth() + 1).padStart(2, "0"), String(now.getDate()).padStart(2, "0")].join("-");
}

const DEPARTURE_REASONS: Record<string, { value: string; label: string }[]> = {
  transferred: [{ value: "external_transfer", label: "Transferência para outra instituição" }],
  inactive: [
    { value: "withdrawal", label: "Desistência / solicitação da família" },
    { value: "administrative_inactivation", label: "Inativação administrativa" },
    { value: "other", label: "Outro motivo" },
  ],
  graduated: [{ value: "graduation", label: "Conclusão da etapa / curso" }],
  cancelled: [{ value: "cancellation", label: "Cancelamento do registro" }],
};

const DEPARTURE_LABELS: Record<string, string> = {
  transferred: "Transferido",
  inactive: "Inativo",
  graduated: "Concluído",
  cancelled: "Cancelado",
};

export default function StudentRecordManagement({
  schoolSlug,
  student,
  guardians,
  onSaved,
}: {
  schoolSlug: string;
  student: Student;
  guardians: readonly Guardian[];
  onSaved: () => Promise<void>;
}) {
  const [fullName, setFullName] = useState(student.fullName);
  const [preferredName, setPreferredName] = useState(student.preferredName ?? "");
  const [birthDate, setBirthDate] = useState(student.birthDate ?? "");
  const [profileSaving, setProfileSaving] = useState(false);
  const [editingGuardianId, setEditingGuardianId] = useState<string | null>(null);
  const [contactId, setContactId] = useState<string | null>(null);
  const [guardianName, setGuardianName] = useState("");
  const [guardianEmail, setGuardianEmail] = useState("");
  const [guardianPhone, setGuardianPhone] = useState("");
  const [relationship, setRelationship] = useState("");
  const [legal, setLegal] = useState(true);
  const [financial, setFinancial] = useState(false);
  const [pickup, setPickup] = useState(false);
  const [academic, setAcademic] = useState(true);
  const [financeAccess, setFinanceAccess] = useState(false);
  const [primary, setPrimary] = useState(true);
  const [guardianStatus, setGuardianStatus] = useState<"active" | "inactive">("active");
  const [guardianSaving, setGuardianSaving] = useState(false);
  const [departureStatus, setDepartureStatus] = useState("transferred");
  const [departureReason, setDepartureReason] = useState("external_transfer");
  const [departureDate, setDepartureDate] = useState(todayLocal);
  const [departureNotes, setDepartureNotes] = useState("");
  const [closing, setClosing] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    setFullName(student.fullName);
    setPreferredName(student.preferredName ?? "");
    setBirthDate(student.birthDate ?? "");
  }, [student.id, student.fullName, student.preferredName, student.birthDate]);

  useEffect(() => {
    const options = DEPARTURE_REASONS[departureStatus] ?? [];
    setDepartureReason(options[0]?.value ?? "");
  }, [departureStatus]);

  function resetGuardianForm() {
    setEditingGuardianId(null);
    setContactId(null);
    setGuardianName("");
    setGuardianEmail("");
    setGuardianPhone("");
    setRelationship("");
    setLegal(true);
    setFinancial(false);
    setPickup(false);
    setAcademic(true);
    setFinanceAccess(false);
    setPrimary(true);
    setGuardianStatus("active");
  }

  function editGuardian(guardian: Guardian) {
    setEditingGuardianId(guardian.id);
    setContactId(guardian.contactId);
    setGuardianName(guardian.fullName);
    setGuardianEmail(guardian.email ?? "");
    setGuardianPhone(guardian.phone ?? "");
    setRelationship(guardian.relationship);
    setLegal(guardian.isLegalResponsible);
    setFinancial(guardian.isFinancialResponsible);
    setPickup(guardian.authorizedPickup);
    setAcademic(guardian.canViewAcademic);
    setFinanceAccess(guardian.canViewFinance);
    setPrimary(guardian.isPrimary);
    setGuardianStatus(guardian.status === "inactive" ? "inactive" : "active");
    setError("");
    setNotice("");
  }

  async function saveProfile(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setProfileSaving(true);
    setError("");
    setNotice("");
    try {
      await sendJson<{ updated: boolean }>(
        `/${schoolSlug}/api/students/${student.id}/profile`,
        "PUT",
        { fullName, preferredName: preferredName || null, birthDate: birthDate || null },
      );
      setNotice("Dados pessoais atualizados no cadastro oficial.");
      await onSaved();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Não foi possível atualizar os dados.");
    } finally {
      setProfileSaving(false);
    }
  }

  async function saveGuardian(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setGuardianSaving(true);
    setError("");
    setNotice("");
    try {
      await sendJson<{ guardianId: string; saved: boolean }>(
        `/${schoolSlug}/api/students/${student.id}/guardians`,
        "POST",
        {
          contactId,
          fullName: guardianName || null,
          email: guardianEmail || null,
          phone: guardianPhone || null,
          relationship,
          isLegalResponsible: legal,
          isFinancialResponsible: financial,
          authorizedPickup: pickup,
          canViewAcademic: academic,
          canViewFinance: financeAccess,
          isPrimary: primary,
          status: guardianStatus,
        },
      );
      setNotice(editingGuardianId ? "Responsável atualizado." : "Responsável vinculado ao estudante.");
      resetGuardianForm();
      await onSaved();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Não foi possível salvar o responsável.");
    } finally {
      setGuardianSaving(false);
    }
  }

  async function closeRecord(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const statusLabel = DEPARTURE_LABELS[departureStatus] ?? departureStatus;
    if (!window.confirm(`Confirmar o encerramento do vínculo escolar como "${statusLabel}"? Esta ação será registrada no histórico e não poderá ser desfeita por esta tela.`)) {
      return;
    }
    setClosing(true);
    setError("");
    setNotice("");
    try {
      await sendJson<{ closed: boolean }>(
        `/${schoolSlug}/api/students/${student.id}/lifecycle`,
        "POST",
        {
          recordStatus: departureStatus,
          effectiveOn: departureDate,
          reason: departureReason,
          notes: departureNotes || null,
        },
      );
      setNotice(`Vínculo escolar encerrado: ${statusLabel}. O histórico e os documentos permanecem no cadastro.`);
      await onSaved();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Não foi possível encerrar o vínculo.");
    } finally {
      setClosing(false);
    }
  }

  return (
    <div className={styles.stack}>
      {error && <p className={styles.error} role="alert">{error}</p>}
      {notice && <p className={styles.notice} role="status">{notice}</p>}

      <section className={styles.panel}>
        <div className={styles.heading}>
          <div>
            <p className={styles.eyebrow}>DADOS PESSOAIS</p>
            <h3>Atualizar cadastro do estudante</h3>
          </div>
          <span className={styles.tag}>Registro único</span>
        </div>
        <form className={styles.form} onSubmit={saveProfile}>
          <label>
            <span>Nome completo</span>
            <input value={fullName} onChange={(event) => setFullName(event.target.value)} minLength={2} maxLength={160} required />
          </label>
          <label>
            <span>Nome de preferência</span>
            <input value={preferredName} onChange={(event) => setPreferredName(event.target.value)} maxLength={160} />
          </label>
          <label>
            <span>Data de nascimento</span>
            <input type="date" value={birthDate} onChange={(event) => setBirthDate(event.target.value)} />
          </label>
          <button className={styles.primary} type="submit" disabled={profileSaving}>
            {profileSaving ? "Salvando..." : "Salvar dados pessoais"}
          </button>
        </form>
      </section>

      <section className={styles.panel}>
        <div className={styles.heading}>
          <div>
            <p className={styles.eyebrow}>FAMÍLIA E RESPONSABILIDADE</p>
            <h3>Gerenciar responsáveis</h3>
            <p className={styles.description}>Um contato pode estar ligado a mais de um estudante. Atualizações de nome, telefone e e-mail são compartilhadas no cadastro institucional.</p>
          </div>
          <span className={styles.tag}>{guardians.filter((item) => item.status === "active").length} ativo(s)</span>
        </div>
        {guardians.length > 0 && (
          <div className={styles.guardianList}>
            {guardians.map((guardian) => (
              <article className={styles.guardian} key={guardian.id}>
                <div>
                  <strong>{guardian.fullName}</strong>
                  <p>{guardian.relationship} · {guardian.status === "active" ? "Ativo" : "Inativo"}</p>
                  <small>{guardian.email || "Sem e-mail"} · {guardian.phone || "Sem telefone"}</small>
                  <div className={styles.flags}>
                    {guardian.isLegalResponsible && <span>Legal</span>}
                    {guardian.isFinancialResponsible && <span>Financeiro</span>}
                    {guardian.authorizedPickup && <span>Retirada</span>}
                    {guardian.canViewAcademic && <span>Acadêmico</span>}
                    {guardian.canViewFinance && <span>Acesso financeiro</span>}
                    {guardian.isPrimary && <span>Principal</span>}
                  </div>
                </div>
                <button type="button" className={styles.secondary} onClick={() => editGuardian(guardian)}>Editar</button>
              </article>
            ))}
          </div>
        )}

        <form className={styles.form} onSubmit={saveGuardian}>
          <div className={styles.formHeading}>
            <strong>{editingGuardianId ? "Editar vínculo e contato" : "Adicionar responsável"}</strong>
            {editingGuardianId && <button type="button" className={styles.textButton} onClick={resetGuardianForm}>Cancelar edição</button>}
          </div>
          <div className={styles.formGrid}>
            <label>
              <span>Nome completo</span>
              <input value={guardianName} onChange={(event) => setGuardianName(event.target.value)} minLength={2} maxLength={160} required />
            </label>
            <label>
              <span>Parentesco / relação</span>
              <input value={relationship} onChange={(event) => setRelationship(event.target.value)} minLength={2} maxLength={60} placeholder="Mãe, pai, avó..." required />
            </label>
            <label>
              <span>E-mail</span>
              <input type="email" value={guardianEmail} onChange={(event) => setGuardianEmail(event.target.value)} maxLength={254} />
            </label>
            <label>
              <span>Telefone</span>
              <input value={guardianPhone} onChange={(event) => setGuardianPhone(event.target.value)} maxLength={30} />
            </label>
          </div>
          <div className={styles.checkGrid}>
            <label><input type="checkbox" checked={legal} onChange={(event) => setLegal(event.target.checked)} /> Responsável legal</label>
            <label><input type="checkbox" checked={financial} onChange={(event) => setFinancial(event.target.checked)} /> Responsável financeiro</label>
            <label><input type="checkbox" checked={pickup} onChange={(event) => setPickup(event.target.checked)} /> Autorizado a retirar</label>
            <label><input type="checkbox" checked={academic} onChange={(event) => setAcademic(event.target.checked)} /> Acesso acadêmico</label>
            <label><input type="checkbox" checked={financeAccess} onChange={(event) => setFinanceAccess(event.target.checked)} /> Acesso financeiro</label>
            <label><input type="checkbox" checked={primary} onChange={(event) => setPrimary(event.target.checked)} /> Responsável principal</label>
          </div>
          {editingGuardianId && (
            <label>
              <span>Situação do vínculo</span>
              <select value={guardianStatus} onChange={(event) => setGuardianStatus(event.target.value as "active" | "inactive")}>
                <option value="active">Ativo</option>
                <option value="inactive">Inativo (preservar histórico)</option>
              </select>
            </label>
          )}
          <div className={styles.actions}>
            <button className={styles.primary} type="submit" disabled={guardianSaving}>
              {guardianSaving ? "Salvando..." : editingGuardianId ? "Salvar responsável" : "Vincular responsável"}
            </button>
          </div>
        </form>
      </section>

      {student.recordStatus === "active" ? (
        <section className={styles.panel}>
          <div className={styles.heading}>
            <div>
              <p className={styles.eyebrow}>ENCERRAMENTO DE VÍNCULO</p>
              <h3>Saída ou conclusão do estudante</h3>
              <p className={styles.description}>Registra transferência para outra instituição, desistência, conclusão ou cancelamento. A ficha, os documentos e o histórico de turmas são preservados.</p>
            </div>
          </div>
          <form className={styles.form} onSubmit={closeRecord}>
            <div className={styles.formGrid}>
              <label>
                <span>Situação final</span>
                <select value={departureStatus} onChange={(event) => setDepartureStatus(event.target.value)}>
                  <option value="transferred">Transferido para outra instituição</option>
                  <option value="inactive">Inativo / desistência</option>
                  <option value="graduated">Concluído</option>
                  <option value="cancelled">Cancelado</option>
                </select>
              </label>
              <label>
                <span>Motivo</span>
                <select value={departureReason} onChange={(event) => setDepartureReason(event.target.value)} required>
                  {(DEPARTURE_REASONS[departureStatus] ?? []).map((item) => (
                    <option value={item.value} key={item.value}>{item.label}</option>
                  ))}
                </select>
              </label>
              <label>
                <span>Data efetiva</span>
                <input type="date" value={departureDate} onChange={(event) => setDepartureDate(event.target.value)} max={todayLocal()} required />
              </label>
            </div>
            <label>
              <span>Observações (opcional)</span>
              <textarea value={departureNotes} onChange={(event) => setDepartureNotes(event.target.value)} maxLength={500} rows={2} />
            </label>
            <p className={styles.warning}>O encerramento é uma operação oficial e registrada. A turma atual será encerrada na data indicada; a operação não exclui documentos nem histórico.</p>
            <button className={styles.danger} type="submit" disabled={closing}>
              {closing ? "Registrando saída..." : "Confirmar encerramento do vínculo"}
            </button>
          </form>
        </section>
      ) : (
        <section className={styles.panel}>
          <div className={styles.heading}>
            <div>
              <p className={styles.eyebrow}>VÍNCULO ENCERRADO</p>
              <h3>Registro preservado</h3>
              <p className={styles.description}>Situação: {DEPARTURE_LABELS[student.recordStatus] ?? student.recordStatus}. Data registrada: {student.leftAt ?? "não informada"}. O histórico permanece consultável. Esta tela não permite reativação.</p>
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
