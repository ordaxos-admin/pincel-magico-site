import "server-only";

import { createClient } from "./server";
import { getSchoolMembership } from "./school-access";

export class SchoolFinanceError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(message: string, status = 400, code = "school_finance_error") {
    super(message);
    this.name = "SchoolFinanceError";
    this.status = status;
    this.code = code;
  }
}

export type SchoolFinanceMetrics = Readonly<{
  activeMonthlyPlanCount: number;
  monthlyContractValue: number;
  openReceivableBalance: number;
  overdueReceivableBalance: number;
  receiptsThisMonth: number;
  openPayablesBalance: number;
  cashPosition: number;
}>;

export type SchoolFinancePlan = Readonly<{
  id: string;
  studentId: string;
  studentName: string;
  contractNumber: string | null;
  description: string;
  monthlyAmount: number;
  discountAmount: number;
  dueDay: number;
  startsOn: string;
  endsOn: string | null;
  billingFrequency: string;
  status: string;
}>;

export type SchoolFinancePlanTermVersion = Readonly<{
  id: string;
  billingPlanId: string;
  effectiveOn: string;
  description: string;
  monthlyAmount: number;
  discountAmount: number;
  dueDay: number;
  previousDescription: string;
  previousMonthlyAmount: number;
  previousDiscountAmount: number;
  previousDueDay: number;
  reason: string;
  changedAt: string;
}>;

export type SchoolFinanceCharge = Readonly<{
  id: string;
  studentId: string;
  studentName: string;
  billingPlanId: string | null;
  referenceCode: string | null;
  competence: string;
  description: string;
  chargeType: string;
  totalAmount: number;
  amountPaid: number;
  hasPaymentHistory: boolean;
  balance: number;
  dueOn: string;
  status: string;
  issuedAt: string | null;
}>;

export type SchoolFinancePayment = Readonly<{
  id: string;
  studentId: string;
  studentName: string;
  receiptNumber: string;
  amount: number;
  paymentMethod: string;
  status: string;
  paidAt: string | null;
  confirmedAt: string | null;
}>;

export type SchoolFinancePayable = Readonly<{
  id: string;
  vendorName: string;
  documentNumber: string | null;
  description: string;
  competence: string;
  totalAmount: number;
  amountPaid: number;
  balance: number;
  dueOn: string;
  status: string;
}>;

export type SchoolFinanceCashAccount = Readonly<{
  id: string;
  code: string;
  name: string;
  accountType: string;
  openingBalance: number;
  currentBalance: number;
  isActive: boolean;
}>;

export type SchoolFinanceCashTransaction = Readonly<{
  id: string;
  accountName: string;
  direction: "inflow" | "outflow";
  amount: number;
  occurredAt: string;
  description: string;
  sourceType: string;
  reference: string | null;
}>;

export type SchoolFinanceOverview = Readonly<{
  metrics: SchoolFinanceMetrics;
  billingPlans: readonly SchoolFinancePlan[];
  billingPlanTermVersions: readonly SchoolFinancePlanTermVersion[];
  receivableCharges: readonly SchoolFinanceCharge[];
  payments: readonly SchoolFinancePayment[];
  payables: readonly SchoolFinancePayable[];
  cashAccounts: readonly SchoolFinanceCashAccount[];
  cashTransactions: readonly SchoolFinanceCashTransaction[];
}>;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function numberValue(value: unknown): number {
  const parsed = typeof value === "number" ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

function booleanValue(value: unknown): boolean {
  if (typeof value !== "boolean") {
    throw new SchoolFinanceError("O resumo financeiro omitiu um indicador obrigatório de histórico de recebimentos.", 502, "invalid_finance_overview");
  }
  return value;
}

function stringValue(value: unknown): string {
  return typeof value === "string" ? value : "";
}

function nullableString(value: unknown): string | null {
  return typeof value === "string" && value ? value : null;
}

function rows<T>(
  value: unknown,
  map: (row: Record<string, unknown>) => T,
): readonly T[] {
  if (!Array.isArray(value)) return Object.freeze([]);
  return Object.freeze(value.filter(isRecord).map(map));
}

function mapOverview(value: unknown): SchoolFinanceOverview {
  if (!isRecord(value) || !isRecord(value.metrics)) {
    throw new SchoolFinanceError("O resumo financeiro retornou um formato inválido.", 502, "invalid_finance_overview");
  }

  const metrics = value.metrics;
  return Object.freeze({
    metrics: Object.freeze({
      activeMonthlyPlanCount: numberValue(metrics.activeMonthlyPlanCount),
      monthlyContractValue: numberValue(metrics.monthlyContractValue),
      openReceivableBalance: numberValue(metrics.openReceivableBalance),
      overdueReceivableBalance: numberValue(metrics.overdueReceivableBalance),
      receiptsThisMonth: numberValue(metrics.receiptsThisMonth),
      openPayablesBalance: numberValue(metrics.openPayablesBalance),
      cashPosition: numberValue(metrics.cashPosition),
    }),
    billingPlans: rows(value.billingPlans, (row) => Object.freeze({
      id: stringValue(row.id),
      studentId: stringValue(row.studentId),
      studentName: stringValue(row.studentName),
      contractNumber: nullableString(row.contractNumber),
      description: stringValue(row.description),
      monthlyAmount: numberValue(row.monthlyAmount),
      discountAmount: numberValue(row.discountAmount),
      dueDay: numberValue(row.dueDay),
      startsOn: stringValue(row.startsOn),
      endsOn: nullableString(row.endsOn),
      billingFrequency: stringValue(row.billingFrequency),
      status: stringValue(row.status),
    })),
    billingPlanTermVersions: rows(value.billingPlanTermVersions, (row) => Object.freeze({
      id: stringValue(row.id),
      billingPlanId: stringValue(row.billingPlanId),
      effectiveOn: stringValue(row.effectiveOn),
      description: stringValue(row.description),
      monthlyAmount: numberValue(row.monthlyAmount),
      discountAmount: numberValue(row.discountAmount),
      dueDay: numberValue(row.dueDay),
      previousDescription: stringValue(row.previousDescription),
      previousMonthlyAmount: numberValue(row.previousMonthlyAmount),
      previousDiscountAmount: numberValue(row.previousDiscountAmount),
      previousDueDay: numberValue(row.previousDueDay),
      reason: stringValue(row.reason),
      changedAt: stringValue(row.changedAt),
    })),    receivableCharges: rows(value.receivableCharges, (row) => Object.freeze({
      id: stringValue(row.id),
      studentId: stringValue(row.studentId),
      studentName: stringValue(row.studentName),
      billingPlanId: nullableString(row.billingPlanId),
      referenceCode: nullableString(row.referenceCode),
      competence: stringValue(row.competence),
      description: stringValue(row.description),
      chargeType: stringValue(row.chargeType),
      totalAmount: numberValue(row.totalAmount),
      amountPaid: numberValue(row.amountPaid),
      hasPaymentHistory: booleanValue(row.hasPaymentHistory),
      balance: numberValue(row.balance),
      dueOn: stringValue(row.dueOn),
      status: stringValue(row.status),
      issuedAt: nullableString(row.issuedAt),
    })),
    payments: rows(value.payments, (row) => Object.freeze({
      id: stringValue(row.id),
      studentId: stringValue(row.studentId),
      studentName: stringValue(row.studentName),
      receiptNumber: stringValue(row.receiptNumber),
      amount: numberValue(row.amount),
      paymentMethod: stringValue(row.paymentMethod),
      status: stringValue(row.status),
      paidAt: nullableString(row.paidAt),
      confirmedAt: nullableString(row.confirmedAt),
    })),
    payables: rows(value.payables, (row) => Object.freeze({
      id: stringValue(row.id),
      vendorName: stringValue(row.vendorName),
      documentNumber: nullableString(row.documentNumber),
      description: stringValue(row.description),
      competence: stringValue(row.competence),
      totalAmount: numberValue(row.totalAmount),
      amountPaid: numberValue(row.amountPaid),
      balance: numberValue(row.balance),
      dueOn: stringValue(row.dueOn),
      status: stringValue(row.status),
    })),
    cashAccounts: rows(value.cashAccounts, (row) => Object.freeze({
      id: stringValue(row.id),
      code: stringValue(row.code),
      name: stringValue(row.name),
      accountType: stringValue(row.accountType),
      openingBalance: numberValue(row.openingBalance),
      currentBalance: numberValue(row.currentBalance),
      isActive: Boolean(row.isActive),
    })),
    cashTransactions: rows(value.cashTransactions, (row) => Object.freeze({
      id: stringValue(row.id),
      accountName: stringValue(row.accountName),
      direction: row.direction === "outflow" ? "outflow" : "inflow",
      amount: numberValue(row.amount),
      occurredAt: stringValue(row.occurredAt),
      description: stringValue(row.description),
      sourceType: stringValue(row.sourceType),
      reference: nullableString(row.reference),
    })),
  });
}

export async function getSchoolFinanceOverview(
  schoolSlug: string,
): Promise<SchoolFinanceOverview> {
  const membership = await getSchoolMembership(schoolSlug);
  if (!membership) {
    throw new SchoolFinanceError("Sessão ou vínculo escolar ativo não encontrado.", 401, "unauthorized");
  }
  if (membership.role !== "school_admin" && membership.role !== "finance") {
    throw new SchoolFinanceError("Acesso restrito ao Financeiro e à Direção.", 403, "forbidden");
  }

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("get_school_finance_overview", {
    p_school_id: membership.schoolId,
  });

  if (error) {
    if (error.code === "42501") {
      throw new SchoolFinanceError("Acesso financeiro não autorizado para esta escola.", 403, "forbidden");
    }
    throw new SchoolFinanceError("Não foi possível carregar os dados financeiros oficiais.", 502, "finance_read_failed");
  }
  return mapOverview(data);
}

export type SchoolFinanceFormOptions = Readonly<{
  students: readonly Readonly<{ id: string; name: string }>[];
  vendors: readonly Readonly<{ id: string; name: string }>[];
  expenseCategories: readonly Readonly<{ id: string; name: string }>[];
}>;

function mapOptions(value: unknown): SchoolFinanceFormOptions {
  if (!isRecord(value)) {
    throw new SchoolFinanceError("As opções financeiras retornaram um formato inválido.", 502, "invalid_finance_options");
  }
  const mapOptionRows = (source: unknown) => rows(source, (row) => Object.freeze({
    id: stringValue(row.id),
    name: stringValue(row.name),
  }));
  return Object.freeze({
    students: mapOptionRows(value.students),
    vendors: mapOptionRows(value.vendors),
    expenseCategories: mapOptionRows(value.expenseCategories),
  });
}

async function requireFinanceMembership(schoolSlug: string, adminOnly = false) {
  const membership = await getSchoolMembership(schoolSlug);
  if (!membership) {
    throw new SchoolFinanceError("Sessão ou vínculo escolar ativo não encontrado.", 401, "unauthorized");
  }
  if (adminOnly ? membership.role !== "school_admin" :
      membership.role !== "school_admin" && membership.role !== "finance") {
    throw new SchoolFinanceError(
      adminOnly ? "Somente a Direção pode aprovar ou configurar esta operação." : "Acesso restrito ao Financeiro e à Direção.",
      403,
      "forbidden",
    );
  }
  return membership;
}

function mapRpcError(error: { code?: string; message?: string } | null): never {
  if (error?.code === "42501") {
    throw new SchoolFinanceError("Operação não autorizada para este perfil ou escola.", 403, "forbidden");
  }
  if (error?.code === "23505") {
    throw new SchoolFinanceError(error.message ?? "O registro já existe ou a operação foi repetida.", 409, "conflict");
  }
  if (error?.code === "P0002" || error?.code === "23503") {
    throw new SchoolFinanceError(error.message ?? "Registro relacionado não encontrado nesta escola.", 404, "not_found");
  }
  if (error?.code === "22003" || error?.code === "40001") {
    throw new SchoolFinanceError(error.message ?? "Saldo ou estado financeiro foi alterado. Atualize e tente novamente.", 409, "financial_conflict");
  }
  if (error?.code === "22023" || error?.code === "23514") {
    throw new SchoolFinanceError(error.message ?? "Os dados informados são inválidos para esta operação.", 400, "validation_error");
  }
  throw new SchoolFinanceError("Não foi possível concluir a operação financeira.", 502, "finance_operation_failed");
}

async function callFinanceRpc<T>(
  schoolSlug: string,
  name: string,
  args: Record<string, unknown>,
  adminOnly = false,
): Promise<T> {
  const membership = await requireFinanceMembership(schoolSlug, adminOnly);
  const supabase = await createClient();
  const { data, error } = await supabase.rpc(name, {
    p_school_id: membership.schoolId,
    ...args,
  });
  if (error) mapRpcError(error);
  return data as T;
}

export async function getSchoolFinanceFormOptions(
  schoolSlug: string,
): Promise<SchoolFinanceFormOptions> {
  const membership = await requireFinanceMembership(schoolSlug);
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("get_school_finance_form_options", {
    p_school_id: membership.schoolId,
  });
  if (error) mapRpcError(error);
  return mapOptions(data);
}

export async function createSchoolBillingPlan(
  schoolSlug: string,
  input: {
    studentId: string; description: string; monthlyAmount: number; discountAmount: number;
    dueDay: number; startsOn: string; endsOn: string | null; contractNumber: string | null;
    billingFrequency: "monthly" | "annual" | "one_time" | "custom";
  },
): Promise<string> {
  return callFinanceRpc(schoolSlug, "create_school_billing_plan", {
    p_student_id: input.studentId, p_description: input.description,
    p_monthly_amount: input.monthlyAmount, p_discount_amount: input.discountAmount,
    p_due_day: input.dueDay, p_starts_on: input.startsOn, p_ends_on: input.endsOn,
    p_contract_number: input.contractNumber, p_billing_frequency: input.billingFrequency,
  });
}

export async function scheduleSchoolBillingPlanTerms(
  schoolSlug: string,
  input: {
    planId: string;
    effectiveOn: string;
    description: string;
    monthlyAmount: number;
    discountAmount: number;
    dueDay: number;
    reason: string;
  },
): Promise<string> {
  return callFinanceRpc(schoolSlug, "schedule_school_billing_plan_terms", {
    p_billing_plan_id: input.planId,
    p_effective_on: input.effectiveOn,
    p_description: input.description,
    p_monthly_amount: input.monthlyAmount,
    p_discount_amount: input.discountAmount,
    p_due_day: input.dueDay,
    p_reason: input.reason,
  }, true);
}

export async function approveSchoolBillingPlan(schoolSlug: string, planId: string): Promise<string> {
  return callFinanceRpc(schoolSlug, "approve_school_billing_plan", { p_billing_plan_id: planId }, true);
}

export async function voidSchoolReceivableCharge(
  schoolSlug: string,
  input: { chargeId: string; reason: string },
): Promise<string> {
  return callFinanceRpc(schoolSlug, "void_school_receivable_charge", {
    p_charge_id: input.chargeId,
    p_reason: input.reason,
  });
}

export async function changeSchoolBillingPlanStatus(
  schoolSlug: string,
  input: {
    planId: string;
    action: "suspend" | "resume" | "end";
    effectiveOn: string | null;
    reason: string;
  },
): Promise<string> {
  return callFinanceRpc(schoolSlug, "change_school_billing_plan_status", {
    p_billing_plan_id: input.planId,
    p_action: input.action,
    p_effective_on: input.effectiveOn,
    p_reason: input.reason,
  }, true);
}

export async function generateSchoolMonthlyCharges(schoolSlug: string, competence: string): Promise<number> {
  return callFinanceRpc(schoolSlug, "generate_school_monthly_charges", { p_competence: competence });
}

export async function recordSchoolPayment(
  schoolSlug: string,
  input: {
    chargeId: string; amount: number; paidAt: string; paymentMethod: string;
    cashAccountId: string; requestId: string; note: string | null;
  },
): Promise<string> {
  return callFinanceRpc(schoolSlug, "record_school_payment", {
    p_charge_id: input.chargeId, p_amount: input.amount, p_paid_at: input.paidAt,
    p_payment_method: input.paymentMethod, p_cash_account_id: input.cashAccountId,
    p_request_id: input.requestId, p_note: input.note,
  });
}

export async function createSchoolVendor(
  schoolSlug: string,
  input: { legalName: string; displayName: string | null; taxIdentifier: string | null; email: string | null; phone: string | null },
): Promise<string> {
  return callFinanceRpc(schoolSlug, "create_school_vendor", {
    p_legal_name: input.legalName, p_display_name: input.displayName,
    p_tax_identifier: input.taxIdentifier, p_email: input.email, p_phone: input.phone,
  });
}

export async function createSchoolPayable(
  schoolSlug: string,
  input: {
    vendorId: string | null; categoryId: string | null; documentNumber: string | null;
    description: string; competence: string; amount: number; dueOn: string;
  },
): Promise<string> {
  return callFinanceRpc(schoolSlug, "create_school_payable", {
    p_vendor_id: input.vendorId, p_category_id: input.categoryId,
    p_document_number: input.documentNumber, p_description: input.description,
    p_competence: input.competence, p_amount: input.amount, p_due_on: input.dueOn,
  });
}

export async function approveSchoolPayable(schoolSlug: string, payableId: string): Promise<string> {
  return callFinanceRpc(schoolSlug, "approve_school_payable", { p_payable_id: payableId }, true);
}

export async function settleSchoolPayable(
  schoolSlug: string,
  input: { payableId: string; amount: number; paidAt: string; paymentMethod: string; cashAccountId: string },
): Promise<string> {
  return callFinanceRpc(schoolSlug, "settle_school_payable", {
    p_payable_id: input.payableId, p_amount: input.amount,
    p_paid_at: input.paidAt, p_method: input.paymentMethod,
    p_cash_account_id: input.cashAccountId,
  });
}

export async function createSchoolCashAccount(
  schoolSlug: string,
  input: {
    code: string; name: string; accountType: string; openingBalance: number;
    openingBalanceDate: string; bankName: string | null; accountReference: string | null;
  },
): Promise<string> {
  return callFinanceRpc(schoolSlug, "create_school_cash_account", {
    p_code: input.code, p_name: input.name, p_account_type: input.accountType,
    p_opening_balance: input.openingBalance, p_opening_balance_date: input.openingBalanceDate,
    p_bank_name: input.bankName, p_account_reference: input.accountReference,
  }, true);
}

export type SchoolBankAccount = Readonly<{
  id: string;
  code: string;
  name: string;
  accountType: string;
}>;

export type SchoolBankStatementLine = Readonly<{
  id: string;
  cashAccountId: string;
  accountName: string;
  externalLineId: string;
  occurredAt: string;
  description: string;
  signedAmount: number;
  externalReference: string | null;
  matchId: string | null;
  cashTransactionId: string | null;
  matchedAt: string | null;
  matchNote: string | null;
}>;

export type SchoolUnmatchedCashTransaction = Readonly<{
  id: string;
  cashAccountId: string;
  accountName: string;
  direction: "inflow" | "outflow";
  amount: number;
  occurredAt: string;
  description: string;
  reference: string | null;
}>;

export type SchoolBankReconciliation = Readonly<{
  accounts: readonly SchoolBankAccount[];
  statementLines: readonly SchoolBankStatementLine[];
  unmatchedCashTransactions: readonly SchoolUnmatchedCashTransaction[];
}>;

export type SchoolBankImportLine = Readonly<{
  externalLineId: string;
  occurredAt: string;
  description: string;
  signedAmount: number;
  externalReference: string | null;
}>;

function mapBankReconciliation(value: unknown): SchoolBankReconciliation {
  if (!isRecord(value)) {
    throw new SchoolFinanceError("A conciliação bancária retornou um formato inválido.", 502, "invalid_bank_reconciliation");
  }
  return Object.freeze({
    accounts: rows(value.accounts, (row) => Object.freeze({
      id: stringValue(row.id),
      code: stringValue(row.code),
      name: stringValue(row.name),
      accountType: stringValue(row.accountType),
    })),
    statementLines: rows(value.statementLines, (row) => Object.freeze({
      id: stringValue(row.id),
      cashAccountId: stringValue(row.cashAccountId),
      accountName: stringValue(row.accountName),
      externalLineId: stringValue(row.externalLineId),
      occurredAt: stringValue(row.occurredAt),
      description: stringValue(row.description),
      signedAmount: numberValue(row.signedAmount),
      externalReference: nullableString(row.externalReference),
      matchId: nullableString(row.matchId),
      cashTransactionId: nullableString(row.cashTransactionId),
      matchedAt: nullableString(row.matchedAt),
      matchNote: nullableString(row.matchNote),
    })),
    unmatchedCashTransactions: rows(value.unmatchedCashTransactions, (row) => Object.freeze({
      id: stringValue(row.id),
      cashAccountId: stringValue(row.cashAccountId),
      accountName: stringValue(row.accountName),
      direction: row.direction === "outflow" ? "outflow" : "inflow",
      amount: numberValue(row.amount),
      occurredAt: stringValue(row.occurredAt),
      description: stringValue(row.description),
      reference: nullableString(row.reference),
    })),
  });
}

export async function getSchoolBankReconciliation(
  schoolSlug: string,
  cashAccountId: string | null = null,
): Promise<SchoolBankReconciliation> {
  const membership = await requireFinanceMembership(schoolSlug);
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("get_school_bank_reconciliation", {
    p_school_id: membership.schoolId,
    p_cash_account_id: cashAccountId,
  });
  if (error) mapRpcError(error);
  return mapBankReconciliation(data);
}

export async function importSchoolBankStatementLines(
  schoolSlug: string,
  cashAccountId: string,
  lines: readonly SchoolBankImportLine[],
): Promise<{ inserted: number; skipped: number }> {
  const result = await callFinanceRpc<unknown>(schoolSlug, "import_school_bank_statement_lines", {
    p_cash_account_id: cashAccountId,
    p_lines: lines.map((line) => ({
      external_line_id: line.externalLineId,
      occurred_at: line.occurredAt,
      description: line.description,
      signed_amount: line.signedAmount,
      external_reference: line.externalReference,
    })),
  });
  if (!isRecord(result)) {
    throw new SchoolFinanceError("O resultado da importação bancária é inválido.", 502, "invalid_bank_import_result");
  }
  return {
    inserted: numberValue(result.inserted),
    skipped: numberValue(result.skipped),
  };
}

export async function matchSchoolBankStatementLine(
  schoolSlug: string,
  input: { statementLineId: string; cashTransactionId: string; note: string | null },
): Promise<string> {
  return callFinanceRpc(schoolSlug, "match_school_bank_statement_line", {
    p_statement_line_id: input.statementLineId,
    p_cash_transaction_id: input.cashTransactionId,
    p_note: input.note,
  });
}
export type SchoolPaymentReversalAllocation = Readonly<{
  allocationId: string;
  paymentId: string;
  receiptNumber: string;
  studentId: string;
  studentName: string;
  chargeDescription: string;
  allocatedAmount: number;
  reversedAmount: number;
  pendingAmount: number;
  availableAmount: number;
  paidAt: string | null;
}>;

export type SchoolPaymentReversalRequest = Readonly<{
  requestId: string;
  allocationId: string;
  receiptNumber: string;
  studentName: string;
  chargeDescription: string;
  amount: number;
  reason: string;
  requestedAt: string;
  requestedBy: string;
}>;

export type SchoolPaymentReversalDecision = Readonly<{
  id: string;
  requestId: string;
  decision: "approved" | "rejected";
  decisionReason: string;
  decidedAt: string;
  receiptNumber: string;
  studentName: string;
  amount: number;
}>;

export type SchoolPaymentReversalOverview = Readonly<{
  allocations: readonly SchoolPaymentReversalAllocation[];
  pendingRequests: readonly SchoolPaymentReversalRequest[];
  recentDecisions: readonly SchoolPaymentReversalDecision[];
}>;

function mapPaymentReversalOverview(value: unknown): SchoolPaymentReversalOverview {
  if (!isRecord(value)) {
    throw new SchoolFinanceError("A consulta de estornos retornou um formato inválido.", 502, "invalid_reversal_overview");
  }

  return Object.freeze({
    allocations: rows(value.allocations, (row) => Object.freeze({
      allocationId: stringValue(row.allocationId),
      paymentId: stringValue(row.paymentId),
      receiptNumber: stringValue(row.receiptNumber),
      studentId: stringValue(row.studentId),
      studentName: stringValue(row.studentName),
      chargeDescription: stringValue(row.chargeDescription),
      allocatedAmount: numberValue(row.allocatedAmount),
      reversedAmount: numberValue(row.reversedAmount),
      pendingAmount: numberValue(row.pendingAmount),
      availableAmount: numberValue(row.availableAmount),
      paidAt: nullableString(row.paidAt),
    })),
    pendingRequests: rows(value.pendingRequests, (row) => Object.freeze({
      requestId: stringValue(row.requestId),
      allocationId: stringValue(row.allocationId),
      receiptNumber: stringValue(row.receiptNumber),
      studentName: stringValue(row.studentName),
      chargeDescription: stringValue(row.chargeDescription),
      amount: numberValue(row.amount),
      reason: stringValue(row.reason),
      requestedAt: stringValue(row.requestedAt),
      requestedBy: stringValue(row.requestedBy),
    })),
    recentDecisions: rows(value.recentDecisions, (row) => Object.freeze({
      id: stringValue(row.id),
      requestId: stringValue(row.requestId),
      decision: row.decision === "approved" ? "approved" : "rejected",
      decisionReason: stringValue(row.decisionReason),
      decidedAt: stringValue(row.decidedAt),
      receiptNumber: stringValue(row.receiptNumber),
      studentName: stringValue(row.studentName),
      amount: numberValue(row.amount),
    })),
  });
}

export async function getSchoolPaymentReversalOverview(
  schoolSlug: string,
): Promise<SchoolPaymentReversalOverview> {
  const membership = await requireFinanceMembership(schoolSlug);
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("get_school_payment_reversal_overview", {
    p_school_id: membership.schoolId,
  });
  if (error) mapRpcError(error);
  return mapPaymentReversalOverview(data);
}

export async function requestSchoolPaymentReversal(
  schoolSlug: string,
  input: { paymentAllocationId: string; amount: number; reason: string },
): Promise<string> {
  return callFinanceRpc(schoolSlug, "request_school_payment_reversal", {
    p_payment_allocation_id: input.paymentAllocationId,
    p_amount: input.amount,
    p_reason: input.reason,
  });
}

export async function decideSchoolPaymentReversal(
  schoolSlug: string,
  input: {
    requestId: string;
    decision: "approved" | "rejected";
    decisionReason: string;
    cashAccountId: string | null;
  },
): Promise<string> {
  return callFinanceRpc(schoolSlug, "decide_school_payment_reversal", {
    p_reversal_request_id: input.requestId,
    p_decision: input.decision,
    p_decision_reason: input.decisionReason,
    p_cash_account_id: input.cashAccountId,
  }, true);
}