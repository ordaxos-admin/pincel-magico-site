import { NextResponse, type NextRequest } from "next/server";
import {
  getSchoolBankReconciliation,
  importSchoolBankStatementLines,
  matchSchoolBankStatementLine,
  SchoolFinanceError,
  type SchoolBankImportLine,
} from "@/lib/supabase/school-finance";
import { getSchoolBySlug } from "@/lib/schools";
import { isSupabaseConfigured } from "@/lib/supabase/config";

type Props = { params: Promise<{ school: string }> };
type Body = Record<string, unknown>;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function optionalUuid(value: string | null): string | null {
  if (!value) return null;
  if (!UUID.test(value)) throw new SchoolFinanceError("Identificador de conta inválido.", 400, "invalid_input");
  return value;
}
function requiredString(body: Body, key: string, maxLength: number): string {
  const value = body[key];
  if (typeof value !== "string" || !value.trim() || value.trim().length > maxLength) {
    throw new SchoolFinanceError(`Campo ${key} inválido.`, 400, "invalid_input");
  }
  return value.trim();
}
function requiredUuid(body: Body, key: string): string {
  const value = requiredString(body, key, 64);
  if (!UUID.test(value)) throw new SchoolFinanceError(`Identificador ${key} inválido.`, 400, "invalid_input");
  return value;
}
function optionalString(body: Body, key: string, maxLength: number): string | null {
  const value = body[key];
  if (value === null || value === undefined || value === "") return null;
  if (typeof value !== "string" || value.trim().length > maxLength) {
    throw new SchoolFinanceError(`Campo ${key} inválido.`, 400, "invalid_input");
  }
  return value.trim() || null;
}
function importLines(value: unknown): readonly SchoolBankImportLine[] {
  if (!Array.isArray(value) || value.length < 1 || value.length > 1000) {
    throw new SchoolFinanceError("Selecione um extrato com 1 a 1.000 linhas.", 400, "invalid_import");
  }
  return value.map((raw, index) => {
    if (typeof raw !== "object" || raw === null || Array.isArray(raw)) {
      throw new SchoolFinanceError(`Linha ${index + 1} do extrato inválida.`, 400, "invalid_import");
    }
    const row = raw as Body;
    const externalLineId = requiredString(row, "externalLineId", 160);
    const description = requiredString(row, "description", 300);
    const occurredAtRaw = requiredString(row, "occurredAt", 80);
    const occurredAt = new Date(occurredAtRaw);
    const signedAmount = typeof row.signedAmount === "number" ? row.signedAmount :
      typeof row.signedAmount === "string" && row.signedAmount.trim() ? Number(row.signedAmount) : NaN;
    if (Number.isNaN(occurredAt.getTime()) || !Number.isFinite(signedAmount) || signedAmount === 0) {
      throw new SchoolFinanceError(`Data ou valor da linha ${index + 1} inválido.`, 400, "invalid_import");
    }
    return {
      externalLineId,
      occurredAt: occurredAt.toISOString(),
      description,
      signedAmount,
      externalReference: optionalString(row, "externalReference", 160),
    };
  });
}

function handleError(error: unknown) {
  if (error instanceof SchoolFinanceError) {
    return NextResponse.json({ error: error.message, code: error.code }, { status: error.status });
  }
  return NextResponse.json(
    { error: "Não foi possível concluir a conciliação bancária.", code: "internal_error" },
    { status: 500 },
  );
}

export async function GET(request: NextRequest, { params }: Props) {
  try {
    const { school } = await params;
    if (!getSchoolBySlug(school)) {
      return NextResponse.json({ error: "Escola não encontrada.", code: "school_not_found" }, { status: 404 });
    }
    if (!isSupabaseConfigured()) {
      return NextResponse.json(
        { error: "A base oficial da escola ainda não foi configurada.", code: "supabase_not_configured" },
        { status: 503 },
      );
    }
    const cashAccountId = optionalUuid(request.nextUrl.searchParams.get("cashAccountId"));
    const reconciliation = await getSchoolBankReconciliation(school, cashAccountId);
    return NextResponse.json({ reconciliation }, {
      headers: { "Cache-Control": "private, no-store" },
    });
  } catch (error) {
    return handleError(error);
  }
}

export async function POST(request: NextRequest, { params }: Props) {
  try {
    const { school } = await params;
    if (!getSchoolBySlug(school)) {
      return NextResponse.json({ error: "Escola não encontrada.", code: "school_not_found" }, { status: 404 });
    }
    if (!isSupabaseConfigured()) {
      return NextResponse.json(
        { error: "A base oficial da escola ainda não foi configurada.", code: "supabase_not_configured" },
        { status: 503 },
      );
    }
    const raw: unknown = await request.json().catch(() => null);
    if (typeof raw !== "object" || raw === null || Array.isArray(raw)) {
      throw new SchoolFinanceError("Corpo da solicitação inválido.", 400, "invalid_input");
    }
    const body = raw as Body;
    const action = requiredString(body, "action", 40);

    if (action === "import") {
      const cashAccountId = requiredUuid(body, "cashAccountId");
      const result = await importSchoolBankStatementLines(school, cashAccountId, importLines(body.lines));
      return NextResponse.json({ action, ...result }, {
        status: 201,
        headers: { "Cache-Control": "private, no-store" },
      });
    }

    if (action === "match") {
      const id = await matchSchoolBankStatementLine(school, {
        statementLineId: requiredUuid(body, "statementLineId"),
        cashTransactionId: requiredUuid(body, "cashTransactionId"),
        note: optionalString(body, "note", 500),
      });
      return NextResponse.json({ action, id }, {
        status: 201,
        headers: { "Cache-Control": "private, no-store" },
      });
    }

    throw new SchoolFinanceError("Ação de conciliação desconhecida.", 400, "invalid_action");
  } catch (error) {
    return handleError(error);
  }
}
