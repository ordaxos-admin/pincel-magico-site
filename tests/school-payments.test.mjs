import assert from "node:assert/strict";
import test from "node:test";
import {
  DEMO_PIX, buildBoletoLine, buildPixPayload, buildReceiptText, buildTxid, createPaymentIntent,
  crc16, getCardInstallments, simulateCardAuthorization,
} from "../src/lib/school-payments.mjs";

function parseTlv(text) {
  const fields = {};
  let index = 0;
  while (index < text.length) {
    const id = text.slice(index, index + 2);
    const length = Number(text.slice(index + 2, index + 4));
    fields[id] = text.slice(index + 4, index + 4 + length);
    index += 4 + length;
  }
  return fields;
}
const bill = { id: 42, studentId: 9, student: "Laura Cardoso", amount: 480, paidAmount: 0, due: "2026-12-10" };

test("CRC-16/CCITT-FALSE matches the standard check value", () => {
  assert.equal(crc16("123456789"), "29B1");
});

test("PIX payload follows the BR Code structure and its CRC validates", () => {
  const payload = buildPixPayload({ amount: 480, txid: "PM20261204C42" });
  const body = payload.slice(0, -4);
  assert.equal(payload.slice(-4), crc16(body));
  const fields = parseTlv(body.slice(0, -4));
  assert.equal(fields["00"], "01");
  assert.equal(fields["53"], "986");
  assert.equal(fields["54"], "480.00");
  assert.equal(fields["58"], "BR");
  assert.equal(parseTlv(fields["26"])["01"], DEMO_PIX.key);
  assert.equal(parseTlv(fields["62"])["05"], "PM20261204C42");
});

test("PIX payload rejects invalid amounts and transaction ids", () => {
  assert.throws(() => buildPixPayload({ amount: 0, txid: "ABC" }), RangeError);
  assert.throws(() => buildPixPayload({ amount: 10, txid: "has space" }), TypeError);
  assert.throws(() => buildPixPayload({ amount: Number.NaN, txid: "ABC" }), RangeError);
});

test("transaction id is alphanumeric and at most 25 characters", () => {
  assert.match(buildTxid(123456, "2026-12-04"), /^[A-Za-z0-9]{1,25}$/);
});

test("boleto line has 47 digits and encodes the open balance", () => {
  const line = buildBoletoLine({ ...bill, paidAmount: 240 });
  assert.equal(line.digits.length, 47);
  assert.ok(line.digits.endsWith("0000024000"));
  assert.match(line.formatted, /^\d{5}\.\d{5} \d{5}\.\d{6} \d{5}\.\d{6} \d \d{14}$/);
});

test("card installments are interest-free, at least R$ 50 each and up to 6x", () => {
  const options = getCardInstallments(480);
  assert.equal(options.length, 6);
  assert.ok(options.every((item) => item.value >= 50 || item.count === 1));
  assert.equal(getCardInstallments(80).length, 1);
  assert.deepEqual(getCardInstallments(0), []);
});

test("payment intent uses the open balance and never mutates the charge", () => {
  const original = { ...bill, paidAmount: 100 };
  const frozen = Object.freeze({ ...original });
  const pix = createPaymentIntent(frozen, "pix", "2026-12-04");
  assert.equal(pix.amount, 380);
  assert.equal(pix.status, "Aguardando pagamento");
  assert.ok(pix.pixCode.includes("380.00"));
  assert.equal(createPaymentIntent(frozen, "boleto", "2026-12-04").expiresAt, "2026-12-07");
  const card = createPaymentIntent(frozen, "card", "2026-12-04", { installments: 3 });
  assert.equal(card.installments, 3);
  assert.deepEqual(frozen, original);
});

test("payment intent rejects settled charges and unknown methods", () => {
  assert.throws(() => createPaymentIntent({ ...bill, paidAmount: 480 }, "pix", "2026-12-04"), /no outstanding balance/);
  assert.throws(() => createPaymentIntent(bill, "cash", "2026-12-04"), TypeError);
});

test("card authorization simulation approves or declines deterministically", () => {
  assert.equal(simulateCardAuthorization(480).approved, true);
  assert.equal(simulateCardAuthorization(480, "declined").approved, false);
  assert.equal(simulateCardAuthorization(30000).approved, false);
});

test("receipt states clearly that it is a demonstration", () => {
  const text = buildReceiptText({ id: 7, student: "Laura Cardoso", amount: 480, method: "PIX", paidAt: "2026-12-04" }, bill, "Escola Demo");
  assert.match(text, /DEMONSTRATIVO/);
  assert.match(text, /04\/12\/2026/);
  assert.match(text, /Nenhum dinheiro foi movimentado/);
});
