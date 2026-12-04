"use client";

import { useMemo, useState } from "react";
import qrcode from "qrcode-generator";
import styles from "./school-payment-checkout.module.css";
import { calculateChargeBalance, registerPayment } from "@/lib/school-academic-finance.mjs";
import {
  DEMO_PIX, PAYMENT_METHOD_LABELS, buildReceiptText, createPaymentIntent, simulateCardAuthorization,
} from "@/lib/school-payments.mjs";
import { formatCurrencyBR, formatDateBR } from "@/lib/format";
import { SCHOOL_PROFILE } from "@/lib/school-profile";

type Bill = { id: number; studentId?: number; student: string; reference: string; due: string; amount: number; paidAmount?: number; status: string };
type Payment = { id: number; chargeId: number; studentId?: number | null; student: string; amount: number; paidAt: string; method: string; note: string };
type Method = "pix" | "boleto" | "card";
type Intent = {
  amount: number; expiresAt: string; pixCode?: string; boleto?: { digits: string; formatted: string };
  installments?: number; installmentOptions?: { count: number; value: number; total: number }[];
};
type Props = {
  mode: "family" | "staff";
  bills: readonly Bill[];
  payments: readonly Payment[];
  allBills: readonly Bill[];
  onPatch: (patch: { bills: Bill[]; payments: Payment[] }) => void;
};

const METHODS: Method[] = ["pix", "boleto", "card"];
const todayIso = () => new Date().toLocaleDateString("en-CA");

function QrSvg({ text }: { text: string }) {
  const svg = useMemo(() => {
    const qr = qrcode(0, "M");
    qr.addData(text);
    qr.make();
    return qr.createSvgTag({ cellSize: 4, margin: 2, scalable: true });
  }, [text]);
  return <div className={styles.qr} role="img" aria-label="QR Code PIX demonstrativo" dangerouslySetInnerHTML={{ __html: svg }} />;
}

export default function SchoolPaymentCheckout({ mode, bills, payments, allBills, onPatch }: Props) {
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [method, setMethod] = useState<Method>("pix");
  const [installments, setInstallments] = useState(1);
  const [feedback, setFeedback] = useState("");
  const [receipt, setReceipt] = useState<string | null>(null);
  const [showAll, setShowAll] = useState(false);
  const today = todayIso();

  const openBills = bills
    .filter((bill) => calculateChargeBalance(bill) > 0)
    .sort((a, b) => a.due.localeCompare(b.due));
  const selected = openBills.find((bill) => bill.id === selectedId) ?? null;
  const listed = showAll ? openBills : openBills.slice(0, 6);
  const intent = useMemo<Intent | null>(() => selected ? (createPaymentIntent(selected, method, today, { installments }) as Intent) : null, [selected, method, installments, today]);
  const lastPayments = payments.slice().sort((a, b) => b.paidAt.localeCompare(a.paidAt) || b.id - a.id).slice(0, 3);

  async function copy(text: string, label: string) {
    try {
      await navigator.clipboard.writeText(text);
      setFeedback(label + " copiado.");
    } catch {
      setFeedback("Não foi possível copiar automaticamente. Selecione o texto e copie.");
    }
  }

  function settle(label: string, note: string) {
    if (!selected || !intent) return;
    try {
      const result = registerPayment(allBills as Bill[], payments as Payment[], {
        id: Date.now(), chargeId: selected.id, amount: intent.amount, paidAt: today, method: label, note,
      });
      onPatch({ bills: result.bills as Bill[], payments: result.payments as Payment[] });
      const payment = result.payments[result.payments.length - 1] as Payment;
      setReceipt(buildReceiptText(payment, selected, SCHOOL_PROFILE.name));
      setFeedback("Pagamento confirmado na simulação e lançado no histórico.");
      setSelectedId(null);
    } catch {
      setFeedback("Não foi possível lançar o pagamento nesta demonstração.");
    }
  }

  function payByCard(outcome: "approved" | "declined") {
    if (!intent) return;
    const result = simulateCardAuthorization(intent.amount, outcome);
    if (!result.approved) { setFeedback(result.reason + " Tente outro cartão ou use PIX."); return; }
    const parcels = intent.installments && intent.installments > 1 ? " em " + intent.installments + "x" : " à vista";
    settle("Cartão" + parcels + " (demonstração)", "Aprovação simulada; nenhum dado de cartão foi coletado.");
  }

  if (openBills.length === 0 && !receipt) {
    return <section className={styles.panel}><h3>Pagamentos</h3><p className={styles.muted}>Nenhuma cobrança em aberto. Tudo em dia por aqui. 🎉</p></section>;
  }

  return (
    <section className={styles.panel} aria-labelledby="checkout-title">
      <div className={styles.head}>
        <div>
          <h3 id="checkout-title">{mode === "family" ? "Pagar mensalidade" : "Gerar cobrança para a família"}</h3>
          <p className={styles.muted}>Escolha a cobrança e a forma de pagamento. <strong>Demonstração:</strong> nenhum dinheiro é movimentado e a chave PIX é fictícia.</p>
        </div>
      </div>

      {feedback && <p className={styles.feedback} role="status">{feedback}</p>}
      {receipt && (
        <div className={styles.receipt}>
          <pre>{receipt}</pre>
          <div className={styles.actions}>
            <button type="button" className={styles.secondary} onClick={() => copy(receipt, "Comprovante")}>Copiar comprovante</button>
            <button type="button" className={styles.secondary} onClick={() => setReceipt(null)}>Fechar</button>
          </div>
        </div>
      )}

      <ul className={styles.list}>
        {listed.map((bill) => {
          const late = bill.due < today;
          const active = bill.id === selectedId;
          return (
            <li key={bill.id} className={active ? styles.active : undefined}>
              <div>
                <strong>{bill.reference}</strong>
                <span>{mode === "staff" ? bill.student + " · " : ""}vence em {formatDateBR(bill.due)}{late ? " · em atraso" : ""}</span>
              </div>
              <b>{formatCurrencyBR(calculateChargeBalance(bill))}</b>
              <button type="button" className={styles.primary} onClick={() => { setSelectedId(active ? null : bill.id); setMethod("pix"); setInstallments(1); setFeedback(""); setReceipt(null); }}>
                {active ? "Fechar" : mode === "family" ? "Pagar" : "Gerar"}
              </button>
            </li>
          );
        })}
      </ul>

      {openBills.length > 6 && <button type="button" className={styles.secondary} onClick={() => setShowAll((value) => !value)}>{showAll ? "Mostrar menos" : "Ver todas as " + openBills.length + " cobranças em aberto"}</button>}

      {selected && intent && (
        <div className={styles.checkout}>
          <div className={styles.tabs} role="tablist" aria-label="Forma de pagamento">
            {METHODS.map((item) => (
              <button key={item} type="button" role="tab" aria-selected={method === item} className={method === item ? styles.tabActive : undefined} onClick={() => { setMethod(item); setFeedback(""); }}>
                {PAYMENT_METHOD_LABELS[item]}
              </button>
            ))}
          </div>
          <p className={styles.total}>Total a pagar <strong>{formatCurrencyBR(intent.amount)}</strong> <span>· válido até {formatDateBR(intent.expiresAt)}</span></p>

          {method === "pix" && intent.pixCode && (
            <div className={styles.method}>
              <QrSvg text={intent.pixCode} />
              <div className={styles.methodBody}>
                <p>Abra o app do seu banco, escolha <b>Pagar com QR Code</b> ou <b>PIX copia e cola</b>.</p>
                <label>PIX copia e cola
                  <textarea readOnly rows={4} value={intent.pixCode} onFocus={(event) => event.currentTarget.select()} />
                </label>
                <p className={styles.muted}>Chave (fictícia): {DEMO_PIX.key} · {DEMO_PIX.merchantName}</p>
                <div className={styles.actions}>
                  <button type="button" className={styles.primary} onClick={() => copy(intent.pixCode ?? "", "Código PIX")}>Copiar código PIX</button>
                  <button type="button" className={styles.secondary} onClick={() => settle("PIX (demonstração)", "Confirmação simulada do PIX.")}>Simular pagamento recebido</button>
                </div>
              </div>
            </div>
          )}

          {method === "boleto" && intent.boleto && (
            <div className={styles.methodBody}>
              <p>Pague em qualquer banco ou app até <b>{formatDateBR(intent.expiresAt)}</b>. A compensação leva até 1 dia útil.</p>
              <label>Linha digitável (fictícia)
                <input readOnly value={intent.boleto.formatted} onFocus={(event) => event.currentTarget.select()} />
              </label>
              <div className={styles.actions}>
                <button type="button" className={styles.primary} onClick={() => copy(intent.boleto!.digits, "Linha digitável")}>Copiar linha digitável</button>
                <button type="button" className={styles.secondary} onClick={() => settle("Boleto (demonstração)", "Compensação simulada do boleto.")}>Simular compensação</button>
              </div>
            </div>
          )}

          {method === "card" && (
            <div className={styles.methodBody}>
              <p>O cartão seria digitado em uma página segura do <b>provedor de pagamentos</b>. A escola nunca vê nem guarda o número do cartão.</p>
              <label>Parcelamento sem juros
                <select value={installments} onChange={(event) => setInstallments(Number(event.target.value))}>
                  {(intent.installmentOptions ?? []).map((option: { count: number; value: number }) => (
                    <option key={option.count} value={option.count}>{option.count}x de {formatCurrencyBR(option.value)}</option>
                  ))}
                </select>
              </label>
              <p className={styles.muted}>Cartão de teste simulado: •••• 4242</p>
              <div className={styles.actions}>
                <button type="button" className={styles.primary} onClick={() => payByCard("approved")}>Simular aprovação</button>
                <button type="button" className={styles.secondary} onClick={() => payByCard("declined")}>Simular recusa</button>
              </div>
            </div>
          )}
        </div>
      )}

      {lastPayments.length > 0 && (
        <div className={styles.history}>
          <h4>Últimos pagamentos</h4>
          <ul>
            {lastPayments.map((payment) => (
              <li key={payment.id}><span>{formatDateBR(payment.paidAt)} · {payment.method}</span><b>{formatCurrencyBR(payment.amount)}</b></li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
