"use client";

import { useCallback, useEffect, useMemo, useState, type ChangeEvent, type FormEvent } from "react";
import type { SchoolBankImportLine, SchoolBankReconciliation, SchoolBankStatementLine } from "@/lib/supabase/school-finance";
import styles from "./school-finance-workspace.module.css";

type Props = { schoolSlug: string };
type Payload = { reconciliation: SchoolBankReconciliation };
type CsvRow = string[];

const currency = (value: number) => value.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const dateTime = (value: string) => {
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? value : parsed.toLocaleString("pt-BR");
};
const dateOnly = (value: string) => new Date(value).toISOString().slice(0, 10);

function normaliseHeader(value: string) {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().toLowerCase().replace(/[\s-]+/g, "_");
}

function parseDelimitedText(text: string): CsvRow[] {
  const clean = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
  const first = clean.split(/\r?\n/, 1)[0] ?? "";
  const delimiter = (first.match(/;/g)?.length ?? 0) > (first.match(/,/g)?.length ?? 0) ? ";" : ",";
  const rows: CsvRow[] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;

  for (let i = 0; i < clean.length; i++) {
    const char = clean[i];
    if (char === '"') {
      if (quoted && clean[i + 1] === '"') { field += '"'; i++; }
      else quoted = !quoted;
    } else if (!quoted && char === delimiter) {
      row.push(field); field = "";
    } else if (!quoted && (char === "\n" || char === "\r")) {
      if (char === "\r" && clean[i + 1] === "\n") i++;
      row.push(field);
      if (row.some((cell) => cell.trim() !== "")) rows.push(row);
      row = []; field = "";
    } else field += char;
  }
  if (quoted) throw new Error("O CSV contém aspas sem fechamento.");
  row.push(field);
  if (row.some((cell) => cell.trim() !== "")) rows.push(row);
  if (rows.length < 2) throw new Error("O arquivo precisa conter cabeçalho e pelo menos uma linha.");
  return rows;
}

function parseBrazilAmount(raw: string): number {
  let value = raw.trim().replace(/R\$/gi, "").replace(/\s/g, "");
  if (value.startsWith("(") && value.endsWith(")")) value = "-" + value.slice(1, -1);
  if (value.includes(",") && value.includes(".")) value = value.replace(/\./g, "").replace(",", ".");
  else if (value.includes(",")) value = value.replace(",", ".");
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed === 0) throw new Error("Valor inválido no CSV: " + raw);
  return Math.round((parsed + Number.EPSILON) * 100) / 100;
}

function parseBankDate(raw: string): string {
  const value = raw.trim();
  const brazil = value.match(/^(\d{2})\/(\d{2})\/(\d{4})(?:\s+(\d{2}):(\d{2})(?::(\d{2}))?)?$/);
  let parsed: Date;
  if (brazil) {
    const [, day, month, year, hour = "12", minute = "00", second = "00"] = brazil;
    parsed = new Date(year + "-" + month + "-" + day + "T" + hour + ":" + minute + ":" + second + "-03:00");
  } else parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) throw new Error("Data inválida no CSV: " + raw);
  return parsed.toISOString();
}

async function stableExternalId(values: readonly string[]): Promise<string> {
  if (!globalThis.crypto?.subtle) throw new Error("O navegador não oferece geração segura de identificador. Inclua a coluna external_line_id no CSV.");
  const input = new TextEncoder().encode(values.join(String.fromCharCode(31)));
  const digest = await globalThis.crypto.subtle.digest("SHA-256", input);
  const hex = Array.from(new Uint8Array(digest)).map((byte) => byte.toString(16).padStart(2, "0")).join("");
  return "sha256:" + hex;
}

async function parseStatementCsv(text: string): Promise<readonly SchoolBankImportLine[]> {
  const rows = parseDelimitedText(text);
  const headers = rows[0].map(normaliseHeader);
  const index = (aliases: readonly string[]) => headers.findIndex((header) => aliases.includes(header));
  const idIndex = index(["external_line_id", "id_externo", "identificador", "id_lancamento", "id"]);
  const dateIndex = index(["occurred_at", "data_hora", "data_movimento", "data", "date", "datetime"]);
  const descriptionIndex = index(["description", "descricao", "historico", "detalhe", "memo"]);
  const amountIndex = index(["signed_amount", "valor_assinado", "valor", "amount", "value"]);
  const referenceIndex = index(["external_reference", "referencia_externa", "referencia", "documento"]);

  if (dateIndex < 0 || descriptionIndex < 0 || amountIndex < 0) {
    throw new Error("Cabeçalhos obrigatórios: data/data_hora, descrição/histórico e valor. O identificador externo é opcional.");
  }

  const result: SchoolBankImportLine[] = [];
  for (let i = 1; i < rows.length; i++) {
    const row = rows[i];
    const occurredAt = parseBankDate(row[dateIndex] ?? "");
    const description = (row[descriptionIndex] ?? "").trim();
    if (!description) throw new Error("A linha " + (i + 1) + " não possui descrição.");
    const signedAmount = parseBrazilAmount(row[amountIndex] ?? "");
    const externalReference = referenceIndex >= 0 ? (row[referenceIndex] ?? "").trim() || null : null;
    const suppliedId = idIndex >= 0 ? (row[idIndex] ?? "").trim() : "";
    const externalLineId = suppliedId || await stableExternalId([
      dateOnly(occurredAt), occurredAt, description, String(signedAmount), externalReference ?? "",
    ]);
    result.push({ externalLineId, occurredAt, description, signedAmount, externalReference });
  }
  if (result.length < 1 || result.length > 1000) throw new Error("O CSV deve conter entre 1 e 1.000 movimentos.");
  return result;
}

function matchingCandidates(line: SchoolBankStatementLine, reconciliation: SchoolBankReconciliation) {
  const direction = line.signedAmount > 0 ? "inflow" : "outflow";
  const amount = Math.abs(line.signedAmount);
  const lineDate = new Date(line.occurredAt).getTime();
  return reconciliation.unmatchedCashTransactions.filter((transaction) =>
    transaction.cashAccountId === line.cashAccountId &&
    transaction.direction === direction &&
    transaction.amount === amount &&
    Math.abs(new Date(transaction.occurredAt).getTime() - lineDate) <= 7 * 24 * 60 * 60 * 1000
  );
}

export default function SchoolBankReconciliationWorkspace({ schoolSlug }: Props) {
  const [reconciliation, setReconciliation] = useState<SchoolBankReconciliation | null>(null);
  const [accountId, setAccountId] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [selectedMatches, setSelectedMatches] = useState<Record<string, string>>({});
  const [note, setNote] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const load = useCallback(async (signal?: AbortSignal, filter = "") => {
    setLoading(true);
    try {
      const query = filter ? "?cashAccountId=" + encodeURIComponent(filter) : "";
      const response = await fetch("/" + encodeURIComponent(schoolSlug) + "/api/finance/bank-reconciliation" + query, {
        cache: "no-store", headers: { Accept: "application/json" }, signal,
      });
      const payload = await response.json().catch(() => null) as (Payload & { error?: string }) | null;
      if (!response.ok) throw new Error(payload?.error ?? "Não foi possível consultar a conciliação.");
      if (!payload?.reconciliation) throw new Error("Resposta de conciliação inválida.");
      setReconciliation(payload.reconciliation);
      setError("");
      setAccountId((current) => current || filter || "");
    } catch (cause) {
      if (!signal?.aborted) setError(cause instanceof Error ? cause.message : "Falha na consulta bancária.");
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }, [schoolSlug]);

  useEffect(() => {
    const controller = new AbortController();
    void load(controller.signal, "");
    return () => controller.abort();
  }, [load]);

  const lines = reconciliation?.statementLines ?? [];
  const unmatchedLines = useMemo(() => lines.filter((line) => !line.matchId), [lines]);
  const matchedCount = lines.length - unmatchedLines.length;
  const refresh = () => void load(undefined, accountId);

  const importCsv = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!file || !accountId) return;
    setBusy(true); setError(""); setMessage("");
    try {
      const parsed = await parseStatementCsv(await file.text());
      const response = await fetch("/" + encodeURIComponent(schoolSlug) + "/api/finance/bank-reconciliation", {
        method: "POST", headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({ action: "import", cashAccountId: accountId, lines: parsed }),
      });
      const payload = await response.json().catch(() => null) as { error?: string; inserted?: number; skipped?: number } | null;
      if (!response.ok) throw new Error(payload?.error ?? "A importação foi rejeitada.");
      setMessage("Importação concluída: " + (payload?.inserted ?? 0) + " novas linhas e " +
        (payload?.skipped ?? 0) + " repetições idênticas ignoradas.");
      setFile(null);
      await load(undefined, accountId);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Não foi possível importar o CSV.");
    } finally { setBusy(false); }
  };

  const matchLine = async (lineId: string) => {
    const cashTransactionId = selectedMatches[lineId];
    if (!cashTransactionId) return;
    setBusy(true); setError(""); setMessage("");
    try {
      const response = await fetch("/" + encodeURIComponent(schoolSlug) + "/api/finance/bank-reconciliation", {
        method: "POST", headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({ action: "match", statementLineId: lineId, cashTransactionId, note: note || null }),
      });
      const payload = await response.json().catch(() => null) as { error?: string } | null;
      if (!response.ok) throw new Error(payload?.error ?? "A correspondência foi rejeitada.");
      setMessage("Movimento conciliado e registrado no histórico.");
      setNote("");
      await load(undefined, accountId);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Falha ao conciliar o movimento.");
    } finally { setBusy(false); }
  };

  const onAccountChange = (event: ChangeEvent<HTMLSelectElement>) => {
    const next = event.target.value;
    setAccountId(next);
    void load(undefined, next);
  };
  const onFileChange = (event: ChangeEvent<HTMLInputElement>) => setFile(event.target.files?.[0] ?? null);

  return (
    <section className={styles.bankPanel}>
      <div className={styles.transactionHeader}>
        <div><h2>Conciliação bancária</h2><p>Importe o extrato e associe cada linha a um movimento já registrado. A conciliação não cria nem altera lançamentos no caixa.</p></div>
        <button className={styles.secondaryButton} type="button" onClick={refresh} disabled={busy || loading}>Atualizar</button>
      </div>
      {(message || error) && <p className={error ? styles.transactionError : styles.transactionNotice} role="status">{error || message}</p>}
      <div className={styles.bankToolbar}>
        <label>Conta bancária<select value={accountId} onChange={onAccountChange} disabled={!reconciliation?.accounts.length || busy}>
          <option value="">Todas as contas</option>
          {reconciliation?.accounts.map((account) => <option key={account.id} value={account.id}>{account.name} · {account.code}</option>)}
        </select></label>
        <div className={styles.bankCounters}>
          <span>{lines.length} linhas no extrato</span><span>{matchedCount} conciliadas</span><span>{unmatchedLines.length} pendentes</span>
        </div>
      </div>

      <form className={styles.bankImport} onSubmit={importCsv}>
        <div><strong>Importar extrato CSV</strong><small>Colunas reconhecidas: data, descrição/histórico e valor. O identificador externo é opcional; sem ele, uma chave estável é calculada pelo conteúdo da linha.</small></div>
        <label className={styles.fileInput}>Selecionar CSV<input type="file" accept=".csv,text/csv" onChange={onFileChange} disabled={busy} /></label>
        {file && <small>{file.name}</small>}
        <button className={styles.primaryButton} type="submit" disabled={busy || loading || !accountId || !file}>Importar linhas</button>
      </form>
      {!accountId && <p className={styles.formHint}>Selecione uma conta bancária para importar um extrato.</p>}
      {loading && <p className={styles.formHint}>Carregando extrato e movimentos em aberto...</p>}
      {!loading && reconciliation?.accounts.length === 0 && <p className={styles.empty}>A Direção ainda não cadastrou uma conta bancária ou provedor de pagamento ativo.</p>}

      <div className={styles.bankLineList}>
        {unmatchedLines.map((line) => {
          const candidates = matchingCandidates(line, reconciliation!);
          const saved = selectedMatches[line.id];
          const selected = saved && candidates.some((candidate) => candidate.id === saved) ? saved : candidates[0]?.id ?? "";
          return (
            <article className={styles.bankLine} key={line.id}>
              <div className={styles.bankLineInfo}>
                <strong>{line.description}</strong><span>{line.accountName} · {dateTime(line.occurredAt)}</span>
                <small>{line.externalLineId}{line.externalReference ? " · Ref. " + line.externalReference : ""}</small>
              </div>
              <strong className={line.signedAmount > 0 ? styles.inflow : styles.outflow}>
                {line.signedAmount > 0 ? "+" : "−"}{currency(Math.abs(line.signedAmount))}
              </strong>
              <div className={styles.bankMatchControls}>
                <select aria-label="Movimento do caixa correspondente" value={selected}
                  onChange={(event) => setSelectedMatches((current) => ({ ...current, [line.id]: event.target.value }))}
                  disabled={!candidates.length || busy}>
                  <option value="">Nenhuma correspondência exata sugerida</option>
                  {candidates.map((candidate) => <option key={candidate.id} value={candidate.id}>
                    {dateTime(candidate.occurredAt)} · {candidate.description} · {currency(candidate.amount)}
                  </option>)}
                </select>
                <button type="button" className={styles.primaryButton} disabled={!selected || busy}
                  onClick={() => void matchLine(line.id)}>Conciliar</button>
              </div>
            </article>
          );
        })}
        {!loading && unmatchedLines.length === 0 && <p className={styles.empty}>Nenhuma linha pendente de conciliação para esta seleção.</p>}
      </div>

      {lines.some((line) => line.matchId) && <div className={styles.bankMatched}>
        <h3>Linhas já conciliadas</h3>
        {lines.filter((line) => line.matchId).map((line) => <div key={line.id}>
          <span>{line.description} · {dateTime(line.occurredAt)}</span>
          <strong>{currency(Math.abs(line.signedAmount))}</strong>
          <small>{line.matchedAt ? "Conciliada em " + dateTime(line.matchedAt) : "Correspondência registrada"}</small>
        </div>)}
      </div>}
      <p className={styles.disclaimer}>Cada linha de extrato e cada movimento do livro-caixa só podem ser usados uma vez. A correspondência exige mesma conta, valor e direção, com diferença de data de no máximo sete dias.</p>
    </section>
  );
}
