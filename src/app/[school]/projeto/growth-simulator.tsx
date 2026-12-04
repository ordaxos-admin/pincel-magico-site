"use client";

import { useState } from "react";
import styles from "./projeto.module.css";

type Props = { ticket: number; overdueTotal: number };

const brl = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 });

export function GrowthSimulator({ ticket, overdueTotal }: Props) {
  const [novos, setNovos] = useState(5);
  const [recup, setRecup] = useState(50);

  const fromStudents = novos * ticket * 12;
  const fromRecovery = Math.round((overdueTotal * recup) / 100);
  const total = fromStudents + fromRecovery;
  const pctA = total ? Math.round((fromStudents / total) * 100) : 0;

  return (
    <div className={styles.sim}>
      <div className={styles.simControls}>
        <label>
          <span>Novos alunos matriculados <b>{novos}</b></span>
          <input type="range" min={0} max={20} value={novos} style={{ "--fill": `${(novos / 20) * 100}%` } as React.CSSProperties} onChange={(e) => setNovos(Number(e.target.value))} />
        </label>
        <label>
          <span>Atraso recuperado <b>{recup}%</b></span>
          <input type="range" min={0} max={100} step={5} value={recup} style={{ "--fill": `${recup}%` } as React.CSSProperties} onChange={(e) => setRecup(Number(e.target.value))} />
        </label>
        <p className={styles.simNote}>Mensalidade média usada: {brl(ticket)} (dados fictícios da demonstração).</p>
      </div>
      <div className={styles.simResult} aria-live="polite">
        <small>Receita adicional estimada em 12 meses</small>
        <strong>{brl(total)}</strong>
        <div className={styles.simBar} aria-hidden="true">
          <i style={{ width: `${pctA}%` }} />
          <i className={styles.simBarB} style={{ width: `${100 - pctA}%` }} />
        </div>
        <ul>
          <li><span className={styles.keyA} />Novas matrículas <b>{brl(fromStudents)}</b></li>
          <li><span className={styles.keyB} />Atrasos recuperados <b>{brl(fromRecovery)}</b></li>
        </ul>
        <p className={styles.simNote}>Simulação ilustrativa para conversar sobre metas. Não é promessa de resultado.</p>
      </div>
    </div>
  );
}
