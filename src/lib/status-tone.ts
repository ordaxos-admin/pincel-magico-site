/**
 * Fonte única (SSOT) das cores de situação usadas nos portais. Cada texto de
 * status é classificado uma única vez; as telas só leem o tom resultante.
 */
export type StatusTone = "success" | "warning" | "danger" | "info" | "neutral";

// Ordem importa: tons mais específicos primeiro (ex.: "Inativa" antes de "Ativa").
const TONES: ReadonlyArray<readonly [StatusTone, readonly string[]]> = [
  ["info", ["aplicada", "justificad", "documentos demonstrativos"]],
  ["danger", ["falta", "atrasad", "vencid", "inativ", "cancelad", "suspens", "sem entregas"]],
  ["warning", ["pendente", "em aberto", "aguardando", "análise", "pré-matr", "parcial", "planejad", "em andamento", "emprestad", "em manuten"]],
  ["success", ["ativo", "ativa", "presente", "entregue", "conclu", "corrigida", "confirmada", "dispon", "em uso", "pago", "quitad", "em dia", "aprovad", "recebid"]],
];

export function getStatusTone(status: string): StatusTone {
  const value = status.toLocaleLowerCase("pt-BR");
  for (const [tone, needles] of TONES) {
    if (needles.some((needle) => value.includes(needle))) return tone;
  }
  return "neutral";
}
