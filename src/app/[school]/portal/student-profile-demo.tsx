"use client";

import { useEffect, useState, type FormEvent } from "react";
import type { SchoolStudent, SchoolStudentProfile } from "@/lib/school-domain";
import ui from "@/components/portal/ui.module.css";
import styles from "./student-profile-demo.module.css";

const EMPTY_PROFILE: SchoolStudentProfile = {
  cpf: "",
  identityDocument: "",
  birthDate: "",
  address: "",
  health: {
    allergies: "",
    medications: "",
    healthPlan: "",
    bloodType: "",
    specialNeeds: "",
    notes: "",
  },
  emergencyContacts: [],
  authorizedPickup: [],
  imageConsentStatus: "not_requested",
  imageConsentUpdatedAt: null,
};

const CONSENT_LABELS: Record<SchoolStudentProfile["imageConsentStatus"], string> = {
  not_requested: "Ainda não solicitado",
  granted: "Autorizado",
  denied: "Não autorizado",
  revoked: "Revogado",
};

function profileFor(student: SchoolStudent): SchoolStudentProfile {
  return {
    ...EMPTY_PROFILE,
    ...student.profile,
    health: { ...EMPTY_PROFILE.health, ...student.profile?.health },
    emergencyContacts: (student.profile?.emergencyContacts ?? []).map((contact) => ({ ...contact })),
    authorizedPickup: [...(student.profile?.authorizedPickup ?? [])],
  };
}

export default function StudentProfileDemo({
  students,
  selectedStudentId,
  canEdit,
  onSelectStudent,
  onSave,
}: {
  students: readonly SchoolStudent[];
  selectedStudentId: number | null;
  canEdit: boolean;
  onSelectStudent: (studentId: number) => void;
  onSave: (studentId: number, profile: SchoolStudentProfile) => void;
}) {
  const student = students.find((item) => item.id === selectedStudentId) ?? students[0] ?? null;
  const [draft, setDraft] = useState<SchoolStudentProfile>(() => student ? profileFor(student) : EMPTY_PROFILE);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const visibleProfile = canEdit ? draft : student ? profileFor(student) : EMPTY_PROFILE;

  useEffect(() => {
    setDraft(student ? profileFor(student) : EMPTY_PROFILE);
    setNotice("");
    setError("");
  }, [student?.id, student?.profile]);

  if (!student) {
    return <section className={ui.panel}><p className={ui.empty}>Nenhum estudante disponível nesta demonstração.</p></section>;
  }

  function update<K extends keyof SchoolStudentProfile>(key: K, value: SchoolStudentProfile[K]) {
    setDraft((current) => ({ ...current, [key]: value }));
  }

  function updateHealth<K extends keyof SchoolStudentProfile["health"]>(
    key: K,
    value: SchoolStudentProfile["health"][K],
  ) {
    setDraft((current) => ({ ...current, health: { ...current.health, [key]: value } }));
  }

  function updateEmergencyContact(
    index: number,
    key: "name" | "relationship" | "phone",
    value: string,
  ) {
    setDraft((current) => ({
      ...current,
      emergencyContacts: current.emergencyContacts.map((contact, itemIndex) =>
        itemIndex === index ? { ...contact, [key]: value } : contact,
      ),
    }));
  }

  function addEmergencyContact() {
    setDraft((current) => ({
      ...current,
      emergencyContacts: [
        ...current.emergencyContacts,
        { id: Date.now(), name: "", relationship: "", phone: "" },
      ],
    }));
  }

  function removeEmergencyContact(index: number) {
    setDraft((current) => ({
      ...current,
      emergencyContacts: current.emergencyContacts.filter((_, itemIndex) => itemIndex !== index),
    }));
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canEdit) return;
    const invalidContact = draft.emergencyContacts.some((contact) => {
      const anyValue = contact.name.trim() || contact.relationship.trim() || contact.phone.trim();
      const complete = contact.name.trim() && contact.relationship.trim() && contact.phone.trim();
      return Boolean(anyValue) && !complete;
    });
    if (invalidContact) {
      setError("Complete nome, vínculo e telefone de cada contato de emergência ou remova a linha vazia.");
      setNotice("");
      return;
    }
    onSave(student.id, {
      ...draft,
      cpf: draft.cpf.trim(),
      identityDocument: draft.identityDocument.trim(),
      address: draft.address.trim(),
      emergencyContacts: draft.emergencyContacts
        .filter((contact) => contact.name.trim() && contact.relationship.trim() && contact.phone.trim())
        .map((contact) => ({
          ...contact,
          name: contact.name.trim(),
          relationship: contact.relationship.trim(),
          phone: contact.phone.trim(),
        })),
      authorizedPickup: draft.authorizedPickup.map((person) => person.trim()).filter(Boolean),
    });
    setError("");
    setNotice("Ficha demonstrativa salva neste navegador. Nenhum dado foi enviado à escola.");
  }

  return (
    <section className={ui.panel}>
      <div className={ui.panelHead}>
        <div>
          <h3>Ficha do estudante</h3>
          <p>Identificação, cuidados, contatos e autorizações em um único cadastro.</p>
        </div>
        <span className={styles.demoTag}>Demonstração · dados fictícios</span>
      </div>

      <div className={styles.studentHeader}>
        <div>
          <strong>{student.name}</strong>
          <span>{student.className} · {student.status}</span>
        </div>
        {canEdit && students.length > 1 && (
          <label className={styles.studentPicker}>
            Estudante
            <select
              value={String(student.id)}
              onChange={(event) => onSelectStudent(Number(event.target.value))}
            >
              {students.map((item) => (
                <option key={item.id} value={item.id}>{item.name} · {item.className}</option>
              ))}
            </select>
          </label>
        )}
      </div>

      {!canEdit && (
        <div className={styles.readOnlyNote}>
          <p>Informações do estudante vinculado à família. Para corrigir ou atualizar os dados, entre em contato com a Secretaria.</p>
          <p>{student.profile ? "Ficha disponibilizada pela Secretaria." : "A Secretaria ainda não disponibilizou os dados complementares desta ficha."}</p>
        </div>
      )}

      <form className={styles.profileForm} onSubmit={submit}>
        <fieldset className={styles.fieldset} disabled={!canEdit}>
          <legend>Identificação e documentos</legend>
          <div className={styles.grid}>
            <label>Data de nascimento
              <input type="date" value={visibleProfile.birthDate} onChange={(event) => update("birthDate", event.target.value)} />
            </label>
            <label>CPF
              <input value={visibleProfile.cpf} onChange={(event) => update("cpf", event.target.value)} maxLength={14} placeholder="Não informado" />
            </label>
            <label>RG ou certidão de nascimento
              <input value={visibleProfile.identityDocument} onChange={(event) => update("identityDocument", event.target.value)} maxLength={80} placeholder="Não informado" />
            </label>
            <label className={styles.fullWidth}>Endereço completo
              <input value={visibleProfile.address} onChange={(event) => update("address", event.target.value)} maxLength={240} placeholder="Rua, número, complemento, bairro e CEP" />
            </label>
          </div>
        </fieldset>

        <fieldset className={styles.fieldset} disabled={!canEdit}>
          <legend>Saúde e cuidados</legend>
          <p className={styles.fieldHint}>Informações importantes para a equipe escolar prestar o atendimento adequado.</p>
          <div className={styles.grid}>
            <label>Alergias
              <input data-profile-field="allergies" value={visibleProfile.health.allergies} onChange={(event) => updateHealth("allergies", event.target.value)} maxLength={240} placeholder="Não informado" />
            </label>
            <label>Medicamentos em uso
              <input value={visibleProfile.health.medications} onChange={(event) => updateHealth("medications", event.target.value)} maxLength={240} placeholder="Não informado" />
            </label>
            <label>Plano de saúde
              <input value={visibleProfile.health.healthPlan} onChange={(event) => updateHealth("healthPlan", event.target.value)} maxLength={120} placeholder="Não informado" />
            </label>
            <label>Tipo sanguíneo
              <select value={visibleProfile.health.bloodType} onChange={(event) => updateHealth("bloodType", event.target.value)}>
                <option value="">Não informado</option>
                {["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"].map((value) => <option key={value}>{value}</option>)}
              </select>
            </label>
            <label className={styles.fullWidth}>Necessidades e cuidados específicos
              <textarea value={visibleProfile.health.specialNeeds} onChange={(event) => updateHealth("specialNeeds", event.target.value)} maxLength={500} placeholder="Informações que a equipe precisa conhecer" />
            </label>
            <label className={styles.fullWidth}>Observações de saúde
              <textarea value={visibleProfile.health.notes} onChange={(event) => updateHealth("notes", event.target.value)} maxLength={500} placeholder="Orientações adicionais para a equipe escolar" />
            </label>
          </div>
        </fieldset>

        <fieldset className={styles.fieldset} disabled={!canEdit}>
          <legend>Contatos de emergência</legend>
          <p className={styles.fieldHint}>Pessoas que a escola deve procurar em caso de necessidade.</p>
          <div className={styles.contactList}>
            {visibleProfile.emergencyContacts.map((contact, index) => (
              <div className={styles.contactRow} key={contact.id}>
                <label>Nome
                  <input value={contact.name} onChange={(event) => updateEmergencyContact(index, "name", event.target.value)} maxLength={120} />
                </label>
                <label>Vínculo
                  <input value={contact.relationship} onChange={(event) => updateEmergencyContact(index, "relationship", event.target.value)} maxLength={60} placeholder="Mãe, pai, avó..." />
                </label>
                <label>Telefone
                  <input type="tel" value={contact.phone} onChange={(event) => updateEmergencyContact(index, "phone", event.target.value)} maxLength={30} />
                </label>
                {canEdit && (
                  <button type="button" className={styles.removeButton} onClick={() => removeEmergencyContact(index)}>
                    Remover
                  </button>
                )}
              </div>
            ))}
          </div>
          {canEdit && (
            <button type="button" className={ui.secondaryButton} onClick={addEmergencyContact}>
              Adicionar contato de emergência
            </button>
          )}
        </fieldset>

        <fieldset className={styles.fieldset} disabled={!canEdit}>
          <legend>Autorizados a buscar o estudante</legend>
          <label className={styles.fullWidth}>Uma pessoa por linha, com nome completo e vínculo
            <textarea
              value={visibleProfile.authorizedPickup.join("\n")}
              onChange={(event) => update("authorizedPickup", event.target.value.split("\n"))}
              maxLength={1000}
              placeholder={"Ex.: Ana Matos · Mãe\nCarlos Matos · Avô"}
            />
          </label>
          <p className={styles.fieldHint}>A conferência de identidade na portaria deverá seguir o procedimento definido pela escola.</p>
        </fieldset>

        <fieldset className={styles.fieldset} disabled={!canEdit}>
          <legend>Autorização de uso de imagem</legend>
          <p className={styles.fieldHint}>Consentimento independente dos demais dados, com registro do estado e possibilidade de revogação.</p>
          <div className={styles.consentRow}>
            <label>Situação
              <select
                value={visibleProfile.imageConsentStatus}
                onChange={(event) => {
                  const status = event.target.value as SchoolStudentProfile["imageConsentStatus"];
                  update("imageConsentStatus", status);
                  update("imageConsentUpdatedAt", status === "not_requested" ? null : new Date().toISOString().slice(0, 10));
                }}
              >
                {Object.entries(CONSENT_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </select>
            </label>
            <div className={styles.consentStatus}>
              <span>Última alteração</span>
              <strong>{visibleProfile.imageConsentUpdatedAt ? new Date(visibleProfile.imageConsentUpdatedAt + "T00:00:00").toLocaleDateString("pt-BR") : "Sem registro"}</strong>
            </div>
          </div>
          <p className={styles.legalNote}>Protótipo de fluxo. O texto jurídico, a forma de coleta e a validade do consentimento precisam ser definidos pela escola antes do uso real.</p>
        </fieldset>

        {error && <p className={ui.liveNotice} role="alert">{error}</p>}
        {notice && <p className={ui.liveNotice} role="status">{notice}</p>}
        {canEdit && <button type="submit" className={ui.primaryButton}>Salvar ficha demonstrativa</button>}
      </form>
    </section>
  );
}
