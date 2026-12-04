"use client";

import { useMemo, useState, type FormEvent } from "react";
import ui from "@/components/portal/ui.module.css";
import styles from "./school-growth-panels.module.css";
import { formatCurrencyBR, formatDateBR } from "@/lib/format";
import type { SchoolCollectionAction, SchoolOperationsData, SchoolRole } from "@/lib/school-domain";
import { SCHOOL_PROFILE } from "@/lib/school-profile";
import { createPaymentIntent } from "@/lib/school-payments.mjs";
import {
  COLLECTION_ACTION_LABELS,
  buildCollectionMessage,
  getCollectionStage,
  getLatestActionByCharge,
  getOverdueBills,
  isPromiseBroken,
  mergeDemoReceivablesSeed,
  registerCollectionAction,
  shiftIsoDate,
  summarizeDelinquency,
} from "@/lib/school-collections.mjs";

type Props = {
  role: SchoolRole;
  data: SchoolOperationsData;
  onPatch: (patch: Partial<SchoolOperationsData>) => void;
};
type Mode = "reminder" | "promise" | "negotiation" | "note";

const localToday = () => new Date().toLocaleDateString("en-CA");
const STAGES = ["reminder", "notice", "contact", "negotiation"] as const;
const BUCKET_TONE: Record<string, string> = { "1-15": "info", "16-30": "warning", "31-60": "warning", "60+": "danger" };

function friendlyError(error: unknown) {
  if (error instanceof RangeError) return "A data prometida deve ser de hoje até 90 dias à frente.";
  if (error instanceof TypeError) return "Preencha os campos obrigatórios (data da promessa ou observação).";
  return "Não foi possível registrar esta ação. Atualize a tela e tente de novo.";
}

export default function SchoolCollectionsPanel({ role, data, onPatch }: Props) {
  const canManage = role === "school_admin" || role === "finance";
  const canNegotiate = role === "school_admin";
  const today = localToday();
  const [openId, setOpenId] = useState<number | null>(null);
  const [mode, setMode] = useState<Mode>("reminder");
  const [draftMessage, setDraftMessage] = useState("");
  const [draftDate, setDraftDate] = useState(shiftIsoDate(today, 3));
  const [draftNote, setDraftNote] = useState("");
  const [feedback, setFeedback] = useState("");

  const summary = useMemo(() => summarizeDelinquency(data.bills, today), [data.bills, today]);
  const overdue = useMemo(() => getOverdueBills(data.bills, today), [data.bills, today]);
  const latest = useMemo(() => getLatestActionByCharge(data.collectionActions), [data.collectionActions]);
  const stageCounts = STAGES.map((id) => ({ id, count: overdue.filter((item) => item.stage.id === id).length }));
  const history = [...data.collectionActions].sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt))).slice(0, 8);
  const maxBucket = Math.max(1, ...summary.buckets.map((bucket) => bucket.amount));

  function appendPix(billId: number) {
    const bill = data.bills.find((item) => item.id === billId);
    if (!bill) return;
    try {
      const intent = createPaymentIntent(bill, "pix", today) as { pixCode: string };
      setDraftMessage((current) => (current.includes(intent.pixCode) ? current : current + "\n\nPague pelo PIX (copia e cola, chave de demonstração):\n" + intent.pixCode));
    } catch {
      setFeedback("Esta cobrança já não tem saldo em aberto.");
    }
  }

  function openCase(billId: number, nextMode: Mode) {
    const bill = overdue.find((item) => item.id === billId);
    if (!bill) return;
    setOpenId(billId);
    setMode(nextMode);
    setDraftMessage(buildCollectionMessage(bill, SCHOOL_PROFILE.name));
    setDraftDate(shiftIsoDate(today, 3));
    setDraftNote("");
    setFeedback("");
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (openId === null) return;
    try {
      const next = registerCollectionAction(data.collectionActions, data.bills, {
        id: Date.now(), chargeId: openId, type: mode,
        message: mode === "reminder" ? draftMessage : "",
        promisedDate: mode === "promise" ? draftDate : null,
        note: draftNote, actorRole: role, createdAt: new Date().toISOString(),
      }, today) as SchoolCollectionAction[];
      onPatch({ collectionActions: next });
      setFeedback("Ação registrada: " + COLLECTION_ACTION_LABELS[mode].toLowerCase() + ". Nada foi enviado para fora do navegador.");
      setOpenId(null);
    } catch (error) {
      setFeedback(friendlyError(error));
    }
  }

  return (
    <>
      <section className={ui.stats} aria-label="Indicadores de inadimplência">
        <article><span>Valor vencido</span><strong>{formatCurrencyBR(summary.totalOverdue)}</strong><small>{summary.overdueCount} cobrança(s) em atraso</small></article>
        <article><span>Taxa de inadimplência</span><strong>{String(summary.delinquencyRate).replace(".", ",")}%</strong><small>do valor cobrado com vencimento até hoje</small></article>
        <article><span>Famílias em atraso</span><strong>{summary.studentsInArrears}</strong><small>estudante(s) com saldo vencido</small></article>
        <article><span>A vencer</span><strong>{formatCurrencyBR(summary.upcoming)}</strong><small>já lançado para os próximos dias</small></article>
      </section>

      <div className={styles.twoCol}>
        <section className={`${ui.panel} ${styles.box}`}>
          <div className={ui.panelHead}><div><h3>Dívida por tempo de atraso</h3><p>Quanto mais antigo, mais difícil recuperar: aja cedo.</p></div></div>
          <ul className={styles.bars}>
            {summary.buckets.map((bucket) => (
              <li key={bucket.id}>
                <span>{bucket.label}</span>
                <span className={styles.track}><span className={styles.fill} data-tone={BUCKET_TONE[bucket.id]} style={{ ["--w" as string]: `${Math.round((bucket.amount / maxBucket) * 100)}%` }} /></span>
                <span>{formatCurrencyBR(bucket.amount)} · {bucket.count}</span>
              </li>
            ))}
          </ul>
        </section>
        <section className={`${ui.panel} ${styles.box}`}>
          <div className={ui.panelHead}><div><h3>Régua de cobrança</h3><p>Cada atraso tem um próximo passo claro e respeitoso.</p></div></div>
          <ul className={styles.bars}>
            {stageCounts.map(({ id, count }) => {
              const stage = getCollectionStage(id === "reminder" ? 2 : id === "notice" ? 10 : id === "contact" ? 20 : 45);
              return (
                <li key={id}>
                  <span>{stage.label}</span>
                  <span className={styles.guide}>{stage.guidance}</span>
                  <span>{count} caso(s)</span>
                </li>
              );
            })}
          </ul>
        </section>
      </div>

      <section className={ui.panel}>
        <div className={ui.panelHead}>
          <div><h3>Famílias para contato</h3><p>Do atraso mais antigo para o mais recente. Prepare o lembrete, registre a promessa ou leve à Direção.</p></div>
          <div className={styles.toolbar}>
            <button type="button" className={ui.secondaryButton} onClick={() => { onPatch(mergeDemoReceivablesSeed(data, today)); setFeedback("Cenário de demonstração carregado sem apagar seus dados."); }}>Carregar cenário de exemplo</button>
          </div>
        </div>
        {feedback && <p className={ui.liveNotice} role="status">{feedback}</p>}
        {overdue.length === 0 && <p className={ui.empty}>Nenhuma cobrança vencida. Use “Carregar cenário de exemplo” para ver como a tela funciona com atrasos.</p>}
        <ul className={styles.cases}>
          {overdue.map((bill) => {
            const action = latest.get(bill.id);
            const broken = isPromiseBroken(action, bill, today);
            const isOpen = openId === bill.id;
            return (
              <li key={bill.id} className={styles.case} data-open={isOpen}>
                <div className={styles.caseHead}>
                  <strong>{bill.student}</strong>
                  <span>{bill.reference} · venceu em {formatDateBR(bill.due)}</span>
                </div>
                <div className={styles.caseMeta}>
                  <span><b>{formatCurrencyBR(bill.balance)}</b> em aberto</span>
                  <span><b>{bill.daysOverdue}</b> dia(s) de atraso</span>
                  <span className={ui.pill} data-tone={bill.stage.tone}>{bill.stage.label}</span>
                  {action && <span>Última ação: {COLLECTION_ACTION_LABELS[action.type as Mode]}{action.promisedDate ? ` para ${formatDateBR(action.promisedDate)}` : ""}</span>}
                  {broken && <span className={ui.pill} data-tone="danger">Promessa não cumprida</span>}
                </div>
                <p className={styles.guide}>{bill.stage.guidance}</p>
                {canManage && !isOpen && (
                  <div className={styles.actionsRow}>
                    <button type="button" className={ui.smallButton} onClick={() => openCase(bill.id, "reminder")}>Preparar lembrete</button>
                    <button type="button" className={ui.smallButton} onClick={() => openCase(bill.id, "promise")}>Registrar promessa</button>
                    {canNegotiate && <button type="button" className={ui.smallButton} onClick={() => openCase(bill.id, "negotiation")}>Negociar</button>}
                    <button type="button" className={ui.smallButton} onClick={() => openCase(bill.id, "note")}>Observação</button>
                  </div>
                )}
                {isOpen && (
                  <form className={styles.composer} onSubmit={submit}>
                    <strong>{COLLECTION_ACTION_LABELS[mode]}</strong>
                    {mode === "reminder" && (<>
                      <label>Mensagem para a família (revise antes de usar)
                        <textarea value={draftMessage} onChange={(event) => setDraftMessage(event.target.value)} maxLength={1000} required />
                      </label>
                      <button type="button" className={ui.smallButton} onClick={() => appendPix(openId as number)}>Incluir PIX copia e cola na mensagem</button>
                    </>)}
                    {mode === "promise" && (
                      <div className={styles.composerRow}>
                        <label>Data prometida para o pagamento
                          <input type="date" value={draftDate} min={today} max={shiftIsoDate(today, 90)} onChange={(event) => setDraftDate(event.target.value)} required />
                        </label>
                      </div>
                    )}
                    {(mode === "negotiation" || mode === "note" || mode === "promise") && (
                      <label>{mode === "negotiation" ? "Condições combinadas (obrigatório)" : "Observação"}
                        <textarea value={draftNote} onChange={(event) => setDraftNote(event.target.value)} maxLength={500} required={mode !== "promise"} placeholder="Ex.: combinou pagar parcelado após o dia 10." />
                      </label>
                    )}
                    <div className={styles.actionsRow}>
                      <button type="submit" className={ui.primaryButton}>{mode === "reminder" ? "Registrar lembrete (demonstração)" : "Salvar"}</button>
                      <button type="button" className={ui.secondaryButton} onClick={() => setOpenId(null)}>Cancelar</button>
                    </div>
                  </form>
                )}
              </li>
            );
          })}
        </ul>
        <p className={styles.note}>Demonstração: nenhuma mensagem sai do navegador. No sistema real, o lembrete seguirá pelo portal, e-mail ou WhatsApp, e a baixa virá do PIX ou boleto emitido pelo banco da escola.</p>
      </section>

      <section className={ui.panel}>
        <div className={ui.panelHead}><div><h3>Histórico de contatos</h3><p>Tudo o que foi feito fica registrado e não pode ser apagado.</p></div></div>
        {history.length === 0 ? <p className={ui.empty}>Nenhuma ação registrada ainda.</p> : (
          <ul className={styles.history}>
            {history.map((item) => (
              <li key={item.id}>
                <strong>{item.student}</strong> · {COLLECTION_ACTION_LABELS[item.type as Mode]}
                {item.promisedDate ? ` para ${formatDateBR(item.promisedDate)}` : ""} · {new Date(item.createdAt).toLocaleString("pt-BR")}
                {item.note && <><br />{item.note}</>}
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
