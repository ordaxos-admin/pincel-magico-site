/**
 * Pagamentos DEMONSTRATIVOS (PIX, boleto e cartão).
 * Nada aqui move dinheiro: a chave PIX, o beneficiário e o boleto são fictícios.
 * A lógica do código PIX segue o padrão EMV do Banco Central (BR Code) para o QR ser lido por apps;
 * ao ler, o app do banco mostrará uma chave inexistente, e isso é esperado na demonstração.
 */

export const DEMO_PIX = Object.freeze({
  key: "pix-demo@pincelmagico.invalid",
  merchantName: "PINCEL MAGICO DEMO",
  city: "SALVADOR",
});

export const PAYMENT_METHODS = Object.freeze(["pix", "boleto", "card"]);
export const PAYMENT_METHOD_LABELS = Object.freeze({
  pix: "PIX",
  boleto: "Boleto",
  card: "Cartão",
});

const MIN_INSTALLMENT = 50;
const MAX_INSTALLMENTS = 6;

function tlv(id, value) {
  const text = String(value);
  return id + String(text.length).padStart(2, "0") + text;
}

/** CRC-16/CCITT-FALSE (poly 0x1021, init 0xFFFF), exigido no final do código PIX. */
export function crc16(text) {
  let crc = 0xffff;
  for (const byte of new TextEncoder().encode(text)) {
    crc ^= byte << 8;
    for (let bit = 0; bit < 8; bit += 1) {
      crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, "0");
}

function asciiUpper(value, max) {
  return String(value)
    .normalize("NFD").replace(/[̀-ͯ]/g, "")
    .replace(/[^A-Za-z0-9 ]/g, "").toUpperCase().trim().slice(0, max);
}

/** Identificador da transação: só letras e números, até 25 caracteres. */
export function buildTxid(chargeId, todayIso) {
  return ("PM" + String(todayIso).replace(/-/g, "") + "C" + String(chargeId)).replace(/[^A-Za-z0-9]/g, "").slice(0, 25);
}

export function buildPixPayload({ amount, txid, pix = DEMO_PIX }) {
  const value = Number(amount);
  if (!Number.isFinite(value) || value <= 0 || value > 99999999.99) throw new RangeError("Invalid PIX amount.");
  if (!/^[A-Za-z0-9]{1,25}$/.test(String(txid))) throw new TypeError("Invalid PIX transaction id.");
  const account = tlv("00", "br.gov.bcb.pix") + tlv("01", pix.key);
  const body = [
    tlv("00", "01"),
    tlv("01", "11"),
    tlv("26", account),
    tlv("52", "0000"),
    tlv("53", "986"),
    tlv("54", value.toFixed(2)),
    tlv("58", "BR"),
    tlv("59", asciiUpper(pix.merchantName, 25)),
    tlv("60", asciiUpper(pix.city, 15)),
    tlv("62", tlv("05", txid)),
  ].join("");
  const withCrcId = body + "6304";
  return withCrcId + crc16(withCrcId);
}

function daysSinceBoletoBase(iso) {
  // Fator de vencimento: dias desde 07/10/1997 (reiniciado em 22/02/2025 no padrão atual).
  const base = Date.UTC(2022, 4, 29);
  const date = new Date(iso + "T12:00:00Z").getTime();
  return Math.max(1000, Math.min(9999, 1000 + Math.round((date - base) / 86400000)));
}

/** Linha digitável FICTÍCIA (47 dígitos) derivada da cobrança; não é um boleto registrado. */
export function buildBoletoLine(bill) {
  const amountCents = Math.round(Math.max(0, Number(bill.amount) - Number(bill.paidAmount || 0)) * 100);
  const seed = String(bill.id).padStart(6, "0");
  const factor = String(daysSinceBoletoBase(bill.due));
  const value = String(amountCents).padStart(10, "0");
  const field1 = "00190" + "00009";
  const field2 = ("0" + seed + "0000").slice(0, 11);
  const field3 = ("0000" + seed + "00").slice(0, 11);
  const digits = field1 + field2 + field3 + "9" + factor + value;
  const formatted = digits.slice(0, 5) + "." + digits.slice(5, 10) + " "
    + digits.slice(10, 15) + "." + digits.slice(15, 21) + " "
    + digits.slice(21, 26) + "." + digits.slice(26, 32) + " "
    + digits.slice(32, 33) + " " + digits.slice(33);
  return { digits, formatted };
}

/** Parcelamento demonstrativo no cartão: sem juros, parcela mínima de R$ 50 e até 6x. */
export function getCardInstallments(amount) {
  const total = Number(amount);
  if (!Number.isFinite(total) || total <= 0) return [];
  const options = [];
  for (let count = 1; count <= MAX_INSTALLMENTS; count += 1) {
    const value = Math.round((total / count) * 100) / 100;
    if (count > 1 && value < MIN_INSTALLMENT) break;
    options.push({ count, value, total: Math.round(value * count * 100) / 100 });
  }
  return options;
}

function addDays(iso, days) {
  const date = new Date(iso + "T12:00:00Z");
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

/**
 * Cria a intenção de pagamento de uma cobrança em aberto.
 * Pode ser paga pelo saldo (valor integral restante); não cria nem altera nada no livro financeiro.
 */
export function createPaymentIntent(bill, method, todayIso, options = {}) {
  if (!PAYMENT_METHODS.includes(method)) throw new TypeError("Unknown payment method.");
  if (!bill || typeof bill !== "object") throw new TypeError("A charge is required.");
  const balance = Math.round((Number(bill.amount) - Number(bill.paidAmount || 0)) * 100) / 100;
  if (!(balance > 0)) throw new Error("Charge has no outstanding balance.");
  const intent = {
    chargeId: bill.id,
    studentId: bill.studentId ?? null,
    student: bill.student,
    method,
    amount: balance,
    createdAt: todayIso,
    expiresAt: addDays(todayIso, method === "boleto" ? 3 : 1),
    status: "Aguardando pagamento",
  };
  if (method === "pix") {
    const txid = buildTxid(bill.id, todayIso);
    return { ...intent, txid, pixCode: buildPixPayload({ amount: balance, txid }), pixKey: DEMO_PIX.key };
  }
  if (method === "boleto") {
    return { ...intent, boleto: buildBoletoLine(bill) };
  }
  const installments = getCardInstallments(balance);
  const chosen = installments.find((item) => item.count === Number(options.installments)) ?? installments[0];
  return { ...intent, installments: chosen?.count ?? 1, installmentValue: chosen?.value ?? balance, installmentOptions: installments };
}

/** Texto do comprovante demonstrativo de um pagamento já lançado. */
export function buildReceiptText(payment, bill, schoolName) {
  const money = (value) => Number(value).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
  const date = String(payment.paidAt).split("-").reverse().join("/");
  return [
    "COMPROVANTE DEMONSTRATIVO · " + schoolName,
    "Aluno: " + payment.student,
    "Referência: " + (bill?.reference ?? "Cobrança escolar"),
    "Valor: " + money(payment.amount),
    "Meio: " + payment.method,
    "Data: " + date,
    "Protocolo: PM-" + String(payment.id).slice(-8),
    "Documento sem valor fiscal. Nenhum dinheiro foi movimentado.",
  ].join("\n");
}

/** Simula a resposta do gateway de cartão: valor acima do limite de teste é recusado. */
export function simulateCardAuthorization(amount, outcome = "approved") {
  if (outcome === "declined") return { approved: false, reason: "Recusado pelo emissor (simulação)." };
  if (Number(amount) > 20000) return { approved: false, reason: "Valor acima do limite de teste." };
  return { approved: true, reason: "" };
}
