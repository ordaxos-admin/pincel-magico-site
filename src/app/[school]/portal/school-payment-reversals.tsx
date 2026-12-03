"use client";

import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import type {
  SchoolFinanceCashAccount,
  SchoolPaymentReversalOverview,
} from "@/lib/supabase/school-finance";
import styles from "./school-finance-workspace.module.css";

type Props = {
  schoolSlug: string;
  canApprove: boolean;
  cashAccounts: readonly SchoolFinanceCashAccount[];
  onChanged: () => void;
};
type Payload = { overview: SchoolPaymentReversalOverview };

const currency = (value: number) => value.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const dateTime = (value: string) => {
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? value : parsed.toLocaleString("pt-BR");
};

export default function SchoolPaymentReversals({
  schoolSlug, canApprove, cashAccounts, onChanged,
}: Props) {
  const [overview, setOverview] = useState<SchoolPaymentReversalOverview | null>(null);
  const [allocationId, setAllocationId] = useState("");
  const [amount, setAmount] = useState("");
  const [requestReason, setRequestReason] = useState("");
  const [cashAccountId, setCashAccountId] = useState("");
  const [decisionReason, setDecisionReason] = useState("Conferência documental realizada pela Direção.");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const load = useCallback(async (signal?: AbortSignal) => {
    setLoading(true);
    try {
      const response = await fetch("/" + encodeURIComponent(schoolSlug) + "/api/finance/reversals", {
        cache: "no-store",
        headers: { Accept: "application/json" },
        signal,
      });
      const payload = await response.json().catch(() => null) as (Payload & { error?: string }) | null;
      if (!response.ok) throw new Error(payload?.error ?? "Não foi possível consultar os estornos.");
      if (!payload?.overview) throw new Error("A resposta de estornos é inválida.");
      setOverview(payload.overview);
      setError("");
    } catch (cause) {
      if (!signal?.aborted) setError(cause instanceof Error ? cause.message : "Falha na consulta de estornos.");
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }, [schoolSlug]);

  useEffect(() => {
    const controller = new AbortController();
    void load(controller.signal);
    return () => controller.abort();
  }, [load]);

  const availableAllocations = useMemo(
    () => overview?.allocations.filter((item) => item.availableAmount > 0) ?? [],
    [overview],
  );
  const activeCashAccounts = useMemo(() => cashAccounts.filter((account) => account.isActive), [cashAccounts]);
  const pendingRequests = overview?.pendingRequests ?? [];
  const recentDecisions = overview?.recentDecisions ?? [];

  useEffect(() => {
    setAllocationId((current) =>
      availableAllocations.some((item) => item.allocationId === current)
        ? current
        : availableAllocations[0]?.allocationId ?? "",
    );
  }, [availableAllocations]);

  useEffect(() => {
    setCashAccountId((current) =>
      activeCashAccounts.some((account) => account.id === current)
        ? current
        : activeCashAccounts[0]?.id ?? "",
    );
  }, [activeCashAccounts]);

  const selectedAllocation = availableAllocations.find((item) => item.allocationId === allocationId);

  const post = async (body: Record<string, unknown>) => {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const response = await fetch("/" + encodeURIComponent(schoolSlug) + "/api/finance/reversals", {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify(body),
      });
      const payload = await response.json().catch(() => null) as { error?: string; id?: string } | null;
      if (!response.ok) throw new Error(payload?.error ?? "A operação de estorno não foi concluída.");
      setMessage("Operação de estorno registrada no histórico imutável.");
      onChanged();
      await load();
      return payload;
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Falha ao registrar estorno.");
      return null;
    } finally {
      setBusy(false);
    }
  };

  const requestReversal = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    void post({
      action: "request",
      allocationId,
      amount: Number(amount),
      reason: requestReason,
    }).then((result) => {
      if (result) {
        setAmount("");
        setRequestReason("");
      }
    });
  };

  const decide = (requestId: string, decision: "approved" | "rejected") => {
    void post({
      action: "decide",
      requestId,
      decision,
      decisionReason,
      cashAccountId: decision === "approved" ? cashAccountId : null,
    });
  };

  return (
    <section className={styles.reversalPanel}>
      <div className={styles.transactionHeader}>
        <div>
          <h2>Estornos e devoluções</h2>
          <p>Pedidos reservam o saldo da alocação. A Direção autoriza ou rejeita; aprovações registram uma saída de caixa sem apagar o recebimento original.</p>
        </div>
        <button className={styles.secondaryButton} type="button" onClick={() => void load()} disabled={loading || busy}>Atualizar</button>
      </div>

      {(message || error) && <p className={error ? styles.transactionError : styles.transactionNotice} role="status">{error || message}</p>}

      <div className={styles.reversalGrid}>
        <article className={styles.reversalCard}>
          <h3>Solicitar devolução</h3>
          <p>Escolha uma alocação de recibo confirmado. Pedidos pendentes já reduzem o saldo disponível para novos estornos.</p>
          <form className={styles.transactionForm} onSubmit={requestReversal}>
            <label>Recibo e estudante
              <select value={allocationId} onChange={(event) => setAllocationId(event.target.value)} disabled={loading || busy || !availableAllocations.length} required>
                <option value="">Selecione uma alocação</option>
                {availableAllocations.map((item) => (
                  <option key={item.allocationId} value={item.allocationId}>
                    {item.receiptNumber} · {item.studentName} · disponível {currency(item.availableAmount)}
                  </option>
                ))}
              </select>
            </label>
            {selectedAllocation && (
              <div className={styles.reversalBalance}>
                <span>Alocado {currency(selectedAllocation.allocatedAmount)}</span>
                <span>Estornado {currency(selectedAllocation.reversedAmount)}</span>
                <span>Reservado {currency(selectedAllocation.pendingAmount)}</span>
                <strong>Disponível {currency(selectedAllocation.availableAmount)}</strong>
              </div>
            )}
            <label>Valor a devolver (R$)
              <input required type="number" min="0.01" step="0.01"
                max={selectedAllocation?.availableAmount ?? undefined}
                value={amount} onChange={(event) => setAmount(event.target.value)} />
            </label>
            <label>Motivo do estorno
              <textarea required minLength={5} maxLength={500} rows={3}
                value={requestReason} onChange={(event) => setRequestReason(event.target.value)}
                placeholder="Informe a justificativa da devolução" />
            </label>
            <button className={styles.primaryButton} type="submit" disabled={busy || loading || !allocationId || !amount || !requestReason.trim()}>
              Solicitar estorno
            </button>
          </form>
          {!loading && availableAllocations.length === 0 && <p className={styles.formHint}>Não há alocações com saldo disponível para estorno.</p>}
        </article>

        <article className={styles.reversalCard}>
          <h3>Pedidos aguardando Direção</h3>
          <p>Somente a Direção pode aprovar ou rejeitar. O mesmo operador que solicitou não pode decidir o próprio pedido.</p>
          {canApprove && (
            <>
              <label className={styles.reversalFullLabel}>Justificativa da decisão
                <textarea rows={2} maxLength={500} minLength={5} value={decisionReason}
                  onChange={(event) => setDecisionReason(event.target.value)} />
              </label>
              <label className={styles.reversalFullLabel}>Conta da devolução
                <select value={cashAccountId} onChange={(event) => setCashAccountId(event.target.value)}>
                  <option value="">Selecione a conta de saída</option>
                  {activeCashAccounts.map((account) => <option key={account.id} value={account.id}>{account.name}</option>)}
                </select>
              </label>
            </>
          )}
          {loading && <p className={styles.formHint}>Consultando pedidos pendentes...</p>}
          {!loading && pendingRequests.length === 0 && <p className={styles.empty}>Nenhuma solicitação pendente.</p>}
          <div className={styles.reversalRequests}>
            {pendingRequests.map((request) => (
              <div className={styles.reversalRequest} key={request.requestId}>
                <div>
                  <strong>{request.receiptNumber} · {request.studentName}</strong>
                  <span>{request.chargeDescription} · {currency(request.amount)}</span>
                  <small>{request.reason} · {dateTime(request.requestedAt)}</small>
                </div>
                {canApprove && (
                  <div className={styles.reversalActions}>
                    <button className={styles.primaryButton} type="button"
                      disabled={busy || !cashAccountId || decisionReason.trim().length < 5}
                      onClick={() => decide(request.requestId, "approved")}>Aprovar e devolver</button>
                    <button className={styles.secondaryButton} type="button"
                      disabled={busy || decisionReason.trim().length < 5}
                      onClick={() => decide(request.requestId, "rejected")}>Rejeitar</button>
                  </div>
                )}
              </div>
            ))}
          </div>
        </article>
      </div>

      {recentDecisions.length > 0 && (
        <div className={styles.reversalHistory}>
          <h3>Decisões recentes</h3>
          {recentDecisions.map((decision) => (
            <div key={decision.id}>
              <span>{decision.receiptNumber} · {decision.studentName} · {currency(decision.amount)}</span>
              <strong className={decision.decision === "approved" ? styles.inflow : styles.outflow}>
                {decision.decision === "approved" ? "Aprovado" : "Rejeitado"}
              </strong>
              <small>{decision.decisionReason} · {dateTime(decision.decidedAt)}</small>
            </div>
          ))}
        </div>
      )}
      <p className={styles.disclaimer}>Os recibos e alocações originais permanecem imutáveis. Uma aprovação gera novo registro de estorno e uma saída de caixa; o saldo da cobrança é recalculado pelas alocações e devoluções confirmadas.</p>
    </section>
  );
}
