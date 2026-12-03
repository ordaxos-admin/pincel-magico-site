import { NextResponse, type NextRequest } from "next/server";
import {
  decideSchoolPaymentReversal,
  getSchoolPaymentReversalOverview,
  requestSchoolPaymentReversal,
  SchoolFinanceError,
} from "@/lib/supabase/school-finance";
import { getSchoolBySlug } from "@/lib/schools";
import { isSupabaseConfigured } from "@/lib/supabase/config";

type Props = { params: Promise<{ school: string }> };
type Body = Record<string, unknown>;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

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
function optionalUuid(body: Body, key: string): string | null {
  const value = body[key];
  if (value === null || value === undefined || value === "") return null;
  if (typeof value !== "string" || !UUID.test(value)) {
    throw new SchoolFinanceError(`Identificador ${key} inválido.`, 400, "invalid_input");
  }
  return value;
}
function amountValue(body: Body): number {
  const value = typeof body.amount === "number" ? body.amount :
    typeof body.amount === "string" && body.amount.trim() ? Number(body.amount) : NaN;
  if (!Number.isFinite(value) || value <= 0) {
    throw new SchoolFinanceError("O valor do estorno deve ser maior que zero.", 400, "invalid_input");
  }
  return value;
}
function handleError(error: unknown) {
  if (error instanceof SchoolFinanceError) {
    return NextResponse.json({ error: error.message, code: error.code }, { status: error.status });
  }
  return NextResponse.json(
    { error: "Não foi possível concluir o estorno do recebimento.", code: "internal_error" },
    { status: 500 },
  );
}

export async function GET(_request: Request, { params }: Props) {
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
    const overview = await getSchoolPaymentReversalOverview(school);
    return NextResponse.json({ overview }, {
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
    const action = requiredString(body, "action", 24);

    if (action === "request") {
      const id = await requestSchoolPaymentReversal(school, {
        paymentAllocationId: requiredUuid(body, "allocationId"),
        amount: amountValue(body),
        reason: requiredString(body, "reason", 500),
      });
      return NextResponse.json({ action, id, status: "requested" }, {
        status: 201,
        headers: { "Cache-Control": "private, no-store" },
      });
    }

    if (action === "decide") {
      const decision = requiredString(body, "decision", 16);
      if (decision !== "approved" && decision !== "rejected") {
        throw new SchoolFinanceError("Decisão inválida.", 400, "invalid_input");
      }
      const cashAccountId = optionalUuid(body, "cashAccountId");
      if (decision === "approved" && !cashAccountId) {
        throw new SchoolFinanceError("Selecione a conta que efetuará a devolução.", 400, "invalid_input");
      }
      const id = await decideSchoolPaymentReversal(school, {
        requestId: requiredUuid(body, "requestId"),
        decision,
        decisionReason: requiredString(body, "decisionReason", 500),
        cashAccountId,
      });
      return NextResponse.json({ action, id, status: decision }, {
        status: 201,
        headers: { "Cache-Control": "private, no-store" },
      });
    }

    throw new SchoolFinanceError("Ação de estorno desconhecida.", 400, "invalid_action");
  } catch (error) {
    return handleError(error);
  }
}
