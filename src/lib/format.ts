/**
 * Fonte única (SSOT) de formatação exibida nos portais. Valores ISO
 * (AAAA-MM-DD) viram DD/MM/AAAA; textos que não são data passam inalterados.
 */
const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;
const ISO_MONTH = /^(\d{4})-(\d{2})$/;

export function formatDateBR(value: string | null | undefined): string {
  if (!value) return "—";
  const date = ISO_DATE.exec(value);
  if (date) return `${date[3]}/${date[2]}/${date[1]}`;
  const month = ISO_MONTH.exec(value);
  if (month) return `${month[2]}/${month[1]}`;
  return value;
}

export function formatCurrencyBR(value: number): string {
  return value.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}
