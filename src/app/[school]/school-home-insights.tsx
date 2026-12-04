"use client";

import { useMemo } from "react";
import styles from "./school-home-insights.module.css";
import { formatCurrencyBR, formatDateBR } from "@/lib/format";
import { summarizeDelinquency } from "@/lib/school-collections.mjs";
import { summarizeAdmissions } from "@/lib/school-admissions.mjs";

type Bill = { id: number; student: string; due: string; amount: number; paidAmount?: number; status: string };
const balanceOf = (bill: Bill) => bill.amount - (bill.paidAmount ?? 0);
type Lead = Parameters<typeof summarizeAdmissions>[0];

type Props = {
  role: "finance" | "school_admin";
  bills: readonly Bill[];
  leads: Lead;
  today: string;
  onOpen: (tab: "cobranca" | "captacao") => void;
};

// Escala de gravidade: do lembrete (amarelo) à negociação (vinho).
const SEVERITY = ["#F5C518", "#F0932B", "#E0482F", "#A50E26"];

const addDays = (iso: string, days: number) => {
  const date = new Date(`${iso}T12:00:00`);
  date.setDate(date.getDate() + days);
  return date.toLocaleDateString("en-CA");
};

export function SchoolHomeInsights({ role, bills, leads, today, onOpen }: Props) {
  const delinquency = useMemo(() => summarizeDelinquency(bills, today), [bills, today]);
  const admissions = useMemo(() => summarizeAdmissions(leads), [leads]);

  const upcoming = useMemo(() => {
    const limit = addDays(today, 10);
    return bills
      .filter((bill) => balanceOf(bill) > 0 && bill.due >= today && bill.due <= limit)
      .sort((a, b) => a.due.localeCompare(b.due))
      .slice(0, 5);
  }, [bills, today]);
  const upcomingTotal = upcoming.reduce((sum, bill) => sum + balanceOf(bill), 0);

  const buckets = delinquency.buckets as { id: string; label: string; amount: number }[];
  const maxBucket = Math.max(1, ...buckets.map((bucket) => bucket.amount));
  const funnel = admissions.funnel as { id: string; label: string; reached: number }[];
  const funnelMax = Math.max(1, ...funnel.map((step) => step.reached));

  return (
    <div className={styles.grid}>
      <section className={styles.card} aria-labelledby="ins-atrasos">
        <div className={styles.head}>
          <div>
            <h3 id="ins-atrasos">Atrasos por faixa de dias</h3>
            <p>{formatCurrencyBR(delinquency.totalOverdue)} vencidos · {String(delinquency.delinquencyRate).replace(".", ",")}% do cobrado</p>
          </div>
          <button type="button" className={styles.link} onClick={() => onOpen("cobranca")}>Abrir cobrança</button>
        </div>
        <ul className={styles.bars}>
          {buckets.map((bucket, index) => (
            <li key={bucket.id}>
              <span>{bucket.label}</span>
              <b><em style={{ width: `${bucket.amount ? Math.max(4, Math.round((bucket.amount / maxBucket) * 100)) : 0}%`, background: SEVERITY[index] ?? SEVERITY[3] }} /></b>
              <small>{formatCurrencyBR(bucket.amount)}</small>
            </li>
          ))}
        </ul>
      </section>

      <section className={styles.card} aria-labelledby="ins-vencer">
        <div className={styles.head}>
          <div>
            <h3 id="ins-vencer">Vencem nos próximos 10 dias</h3>
            <p>{upcoming.length ? `${formatCurrencyBR(upcomingTotal)} a receber` : "Nada a vencer nesse período"}</p>
          </div>
        </div>
        {upcoming.length ? (
          <ul className={styles.list}>
            {upcoming.map((bill) => (
              <li key={bill.id}>
                <div><strong>{bill.student}</strong><small>vence em {formatDateBR(bill.due)}</small></div>
                <b>{formatCurrencyBR(balanceOf(bill))}</b>
              </li>
            ))}
          </ul>
        ) : (
          <p className={styles.empty}>Quando houver cobranças a vencer, elas aparecem aqui.</p>
        )}
      </section>

      {role === "school_admin" && (
        <section className={`${styles.card} ${styles.wide}`} aria-labelledby="ins-funil">
          <div className={styles.head}>
            <div>
              <h3 id="ins-funil">Funil de matrículas</h3>
              <p>{admissions.open} famílias em conversa · {String(admissions.conversion).replace(".", ",")}% de conversão</p>
            </div>
            <button type="button" className={styles.link} onClick={() => onOpen("captacao")}>Abrir captação</button>
          </div>
          <ul className={styles.funnel}>
            {funnel.map((step, index) => (
              <li key={step.id}>
                <span>{step.label}</span>
                <b><em style={{ width: `${Math.max(6, Math.round((step.reached / funnelMax) * 100))}%`, opacity: 1 - index * 0.15 }} /></b>
                <small>{step.reached}</small>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
