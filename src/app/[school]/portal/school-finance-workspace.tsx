"use client";

import { useCallback, useEffect, useState } from "react";
import type { SchoolFinanceOverview, SchoolFinanceCashAccount } from "@/lib/supabase/school-finance";
import styles from "./school-finance-workspace.module.css";
import SchoolFinanceTransactions from "./school-finance-transactions";
import SchoolBankReconciliationWorkspace from "./school-bank-reconciliation";
import SchoolPaymentReversals from "./school-payment-reversals";

type Props = { schoolSlug: string; canApprove: boolean };
type LoadState = "loading" | "ready" | "error";

const currency = (value: number) => value.toLocaleString("pt-BR", {
  style: "currency",
  currency: "BRL",
});
const date = (value: string | null) => {
  if (!value) return "—";
  const parsed = new Date(value.length === 10 ? value + "T12:00:00" : value);
  return Number.isNaN(parsed.getTime()) ? value : parsed.toLocaleDateString("pt-BR");
};
const statusLabel: Record<string, string> = {
  active: "Ativo",
  suspended: "Suspenso",
  ended: "Encerrado",
  draft: "Rascunho",
  issued: "Emitida",
  partially_paid: "Parcial",
  paid: "Paga",
  overdue: "Em atraso",
  void: "Anulada",
  approved: "Aprovada",
  cancelled: "Cancelada",
  confirmed: "Confirmado",
  pending: "Pendente",
  failed: "Falhou",
  reversed: "Estornado",
};
const methodLabel: Record<string, string> = {
  pix: "PIX",
  bank_slip: "Boleto",
  cash: "Dinheiro",
  bank_transfer: "Transferência",
  credit_card: "Cartão de crédito",
  debit_card: "Cartão de débito",
  other: "Outro",
};

function Status({ value }: { value: string }) {
  return <span className={styles.status}>{statusLabel[value] ?? value}</span>;
}

function Empty({ children }: { children: string }) {
  return <p className={styles.empty}>{children}</p>;
}

export default function SchoolFinanceWorkspace({ schoolSlug, canApprove }: Props) {
  const [overview, setOverview] = useState<SchoolFinanceOverview | null>(null);
  const [state, setState] = useState<LoadState>("loading");
  const [error, setError] = useState("");
  const [revision, setRevision] = useState(0);

  const load = useCallback(async (signal: AbortSignal) => {
    setState("loading");
    setError("");
    try {
      const response = await fetch(`/${encodeURIComponent(schoolSlug)}/api/finance`, {
        method: "GET",
        cache: "no-store",
        headers: { Accept: "application/json" },
        signal,
      });
      const payload: unknown = await response.json().catch(() => null);
      if (!response.ok) {
        const message = typeof payload === "object" && payload !== null &&
          "error" in payload && typeof payload.error === "string"
          ? payload.error
          : "Não foi possível consultar os dados financeiros.";
        throw new Error(message);
      }
      if (typeof payload !== "object" || payload === null ||
          !("overview" in payload) || typeof payload.overview !== "object" ||
          payload.overview === null) {
        throw new Error("A resposta financeira recebida é inválida.");
      }
      setOverview(payload.overview as SchoolFinanceOverview);
      setState("ready");
    } catch (cause) {
      if (signal.aborted) return;
      setOverview(null);
      setError(cause instanceof Error ? cause.message : "Falha ao consultar o Financeiro.");
      setState("error");
    }
  }, [schoolSlug]);

  useEffect(() => {
    const controller = new AbortController();
    void load(controller.signal);
    return () => controller.abort();
  }, [load, revision]);

  const refresh = () => setRevision((value) => value + 1);

  if (state === "loading") {
    return (
      <section className={styles.state} aria-live="polite">
        <span className={styles.spinner} aria-hidden="true" />
        <h2>Carregando Financeiro</h2>
        <p>Consultando os registros oficiais da escola.</p>
      </section>
    );
  }

  if (state === "error" || !overview) {
    return (
      <section className={styles.state} role="alert">
        <div className={styles.stateIcon}>!</div>
        <h2>Financeiro indisponível</h2>
        <p>{error || "Não há dados financeiros disponíveis."}</p>
        <button className={styles.primaryButton} onClick={refresh} type="button">Tentar novamente</button>
        <small>Os dados demonstrativos não são usados como registro oficial.</small>
      </section>
    );
  }

  const { metrics } = overview;
  const metricCards = [
    { label: "Contratos mensais ativos", value: String(metrics.activeMonthlyPlanCount), detail: currency(metrics.monthlyContractValue) + " líquidos/mês" },
    { label: "Contas a receber", value: currency(metrics.openReceivableBalance), detail: currency(metrics.overdueReceivableBalance) + " em atraso" },
    { label: "Recebido neste mês", value: currency(metrics.receiptsThisMonth), detail: "Pagamentos confirmados" },
    { label: "Contas a pagar", value: currency(metrics.openPayablesBalance), detail: "Saldo de obrigações aprovadas" },
    { label: "Posição de caixa", value: currency(metrics.cashPosition), detail: "Saldos de contas ativas" },
  ];

  return (
    <div className={styles.workspace}>
      <header className={styles.header}>
        <div>
          <span className={styles.eyebrow}>GESTÃO FINANCEIRA</span>
          <h1>Financeiro</h1>
          <p>Visão consolidada de contratos, cobranças, recebimentos, compromissos e caixa.</p>
        </div>
        <button className={styles.secondaryButton} onClick={refresh} type="button">Atualizar dados</button>
      </header>

      <section className={styles.metrics} aria-label="Indicadores financeiros">
        {metricCards.map((metric) => (
          <article className={styles.metric} key={metric.label}>
            <span>{metric.label}</span>
            <strong>{metric.value}</strong>
            <small>{metric.detail}</small>
          </article>
        ))}
      </section>

      

      <section className={styles.panel}>
        <div className={styles.panelHeading}>
          <div><h2>Planos e contratos</h2><p>Condições recorrentes registradas na base institucional.</p></div>
          <span>{overview.billingPlans.length} registros</span>
        </div>
        {overview.billingPlans.length === 0 ? <Empty>Nenhum plano financeiro cadastrado.</Empty> : (
          <div className={styles.tableScroll}><table>
            <thead><tr><th>Estudante</th><th>Contrato</th><th>Valor mensal</th><th>Desconto</th><th>Vencimento</th><th>Vigência</th><th>Status</th></tr></thead>
            <tbody>{overview.billingPlans.map((plan) => (
              <tr key={plan.id}>
                <td>{plan.studentName}</td><td>{plan.contractNumber ?? plan.description}</td>
                <td>{currency(plan.monthlyAmount)}</td><td>{currency(plan.discountAmount)}</td>
                <td>Dia {plan.dueDay}</td><td>{date(plan.startsOn)} – {date(plan.endsOn)}</td><td><Status value={plan.status} /></td>
              </tr>
            ))}</tbody>
          </table></div>
        )}
      </section>

      <SchoolFinanceTransactions schoolSlug={schoolSlug} canApprove={canApprove} overview={overview} onChanged={refresh} />
<SchoolBankReconciliationWorkspace schoolSlug={schoolSlug} />
<SchoolPaymentReversals schoolSlug={schoolSlug} canApprove={canApprove} cashAccounts={overview.cashAccounts as readonly SchoolFinanceCashAccount[]} onChanged={refresh} />

      <section className={styles.panel}>
        <div className={styles.panelHeading}>
          <div><h2>Contas a receber</h2><p>Valores em aberto calculados por alocações e estornos confirmados.</p></div>
          <span>{overview.receivableCharges.length} cobranças</span>
        </div>
        {overview.receivableCharges.length === 0 ? <Empty>Nenhuma cobrança registrada.</Empty> : (
          <div className={styles.tableScroll}><table>
            <thead><tr><th>Estudante</th><th>Descrição</th><th>Competência</th><th>Vencimento</th><th>Valor</th><th>Recebido</th><th>Saldo</th><th>Status</th></tr></thead>
            <tbody>{overview.receivableCharges.map((charge) => (
              <tr key={charge.id}>
                <td>{charge.studentName}</td><td>{charge.description}</td><td>{date(charge.competence)}</td>
                <td>{date(charge.dueOn)}</td><td>{currency(charge.totalAmount)}</td>
                <td>{currency(charge.amountPaid)}</td><td>{currency(charge.balance)}</td><td><Status value={charge.status} /></td>
              </tr>
            ))}</tbody>
          </table></div>
        )}
      </section>

      <div className={styles.twoColumns}>
        <section className={styles.panel}>
          <div className={styles.panelHeading}>
            <div><h2>Recebimentos</h2><p>Histórico de pagamentos registrados.</p></div>
          </div>
          {overview.payments.length === 0 ? <Empty>Nenhum recebimento registrado.</Empty> : (
            <div className={styles.tableScroll}><table>
              <thead><tr><th>Recibo</th><th>Estudante</th><th>Data</th><th>Meio</th><th>Valor</th><th>Status</th></tr></thead>
              <tbody>{overview.payments.map((payment) => (
                <tr key={payment.id}>
                  <td>{payment.receiptNumber}</td><td>{payment.studentName}</td>
                  <td>{date(payment.confirmedAt ?? payment.paidAt)}</td>
                  <td>{methodLabel[payment.paymentMethod] ?? payment.paymentMethod}</td>
                  <td>{currency(payment.amount)}</td><td><Status value={payment.status} /></td>
                </tr>
              ))}</tbody>
            </table></div>
          )}
        </section>

        <section className={styles.panel}>
          <div className={styles.panelHeading}>
            <div><h2>Contas a pagar</h2><p>Obrigações e pagamentos a fornecedores.</p></div>
          </div>
          {overview.payables.length === 0 ? <Empty>Nenhuma obrigação registrada.</Empty> : (
            <div className={styles.tableScroll}><table>
              <thead><tr><th>Fornecedor</th><th>Descrição</th><th>Vencimento</th><th>Total</th><th>Pago</th><th>Saldo</th></tr></thead>
              <tbody>{overview.payables.map((payable) => (
                <tr key={payable.id}>
                  <td>{payable.vendorName}</td><td>{payable.description}</td><td>{date(payable.dueOn)}</td>
                  <td>{currency(payable.totalAmount)}</td><td>{currency(payable.amountPaid)}</td><td>{currency(payable.balance)}</td>
                </tr>
              ))}</tbody>
            </table></div>
          )}
        </section>
      </div>

      <section className={styles.panel}>
        <div className={styles.panelHeading}>
          <div><h2>Caixa e contas</h2><p>Posição calculada a partir dos saldos iniciais e dos movimentos confirmados.</p></div>
        </div>
        {overview.cashAccounts.length === 0 ? <Empty>Nenhuma conta financeira cadastrada.</Empty> : (
          <div className={styles.accountGrid}>{overview.cashAccounts.map((account) => (
            <article className={styles.account} key={account.id}>
              <span>{account.name}</span><strong>{currency(account.currentBalance)}</strong>
              <small>{account.code} · {account.accountType}</small>
            </article>
          ))}</div>
        )}
        <div className={styles.subheading}><h3>Últimos movimentos</h3></div>
        {overview.cashTransactions.length === 0 ? <Empty>Nenhum movimento de caixa registrado.</Empty> : (
          <div className={styles.tableScroll}><table>
            <thead><tr><th>Data</th><th>Conta</th><th>Descrição</th><th>Tipo</th><th>Valor</th></tr></thead>
            <tbody>{overview.cashTransactions.map((transaction) => (
              <tr key={transaction.id}>
                <td>{date(transaction.occurredAt)}</td><td>{transaction.accountName}</td>
                <td>{transaction.description}</td><td>{transaction.direction === "inflow" ? "Entrada" : "Saída"}</td>
                <td className={transaction.direction === "inflow" ? styles.inflow : styles.outflow}>
                  {transaction.direction === "inflow" ? "+" : "−"}{currency(transaction.amount)}
                </td>
              </tr>
            ))}</tbody>
          </table></div>
        )}
      </section>
      <p className={styles.disclaimer}>Consulta somente leitura. Os valores são provenientes dos registros financeiros oficiais; novos lançamentos, baixas e aprovações serão habilitados por operações transacionais próprias.</p>
    </div>
  );
}
