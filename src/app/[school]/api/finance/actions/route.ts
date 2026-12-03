import { NextResponse, type NextRequest } from "next/server";
import {
  approveSchoolBillingPlan, approveSchoolPayable, changeSchoolBillingPlanStatus, createSchoolBillingPlan, scheduleSchoolBillingPlanTerms,
  createSchoolCashAccount, createSchoolPayable, createSchoolVendor,
  generateSchoolMonthlyCharges, recordSchoolPayment, SchoolFinanceError, settleSchoolPayable, voidSchoolReceivableCharge,
} from "@/lib/supabase/school-finance";
import { getSchoolBySlug } from "@/lib/schools";
import { isSupabaseConfigured } from "@/lib/supabase/config";

type Props = { params: Promise<{ school: string }> };
type Body = Record<string, unknown>;
const uuid = (v: unknown): v is string => typeof v === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(v);
const date = (v: unknown): v is string => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v + "T00:00:00Z")) && new Date(v + "T00:00:00Z").toISOString().slice(0,10) === v;
const str = (b: Body, k: string, optional = false): string | null => {
  const v=b[k];
  if(optional && (v===null || v===undefined || v==="")) return null;
  if(typeof v!=="string" || !v.trim()) throw new SchoolFinanceError(`Campo ${k} inválido.`,400,"invalid_input");
  return v.trim();
};
const id = (b: Body,k: string,optional=false): string|null => {
  const v=str(b,k,optional);
  if(v===null) return null;
  if(!uuid(v)) throw new SchoolFinanceError(`Identificador ${k} inválido.`,400,"invalid_input");
  return v;
};
const day = (b: Body,k: string,optional=false): string|null => {
  const v=str(b,k,optional);
  if(v===null) return null;
  if(!date(v)) throw new SchoolFinanceError(`Data ${k} inválida.`,400,"invalid_input");
  return v;
};
const num = (b: Body,k: string): number => {
  const v=typeof b[k]==="number" ? b[k] : typeof b[k]==="string" ? Number(b[k]) : NaN;
  if(typeof v!=="number" || !Number.isFinite(v)) throw new SchoolFinanceError(`Número ${k} inválido.`,400,"invalid_input");
  return v;
};
const paymentMethod = (b: Body) => {
  const v=str(b,"paymentMethod")!;
  if(!["pix","bank_slip","cash","bank_transfer","credit_card","debit_card","other"].includes(v)) throw new SchoolFinanceError("Meio de pagamento inválido.",400,"invalid_input");
  return v;
};

export async function POST(request: NextRequest,{params}:Props) {
  try {
    const {school}=await params;
    if(!getSchoolBySlug(school)) return NextResponse.json({error:"Escola não encontrada.",code:"school_not_found"},{status:404});
    if(!isSupabaseConfigured()) return NextResponse.json({error:"A base oficial da escola ainda não foi configurada.",code:"supabase_not_configured"},{status:503});
    const raw:unknown=await request.json().catch(()=>null);
    if(typeof raw!=="object" || raw===null || Array.isArray(raw)) throw new SchoolFinanceError("Corpo inválido.",400,"invalid_input");
    const b=raw as Body, action=str(b,"action")!;
    let idResult:string|number;
    switch(action) {
      case "create_billing_plan": {
        const frequency=str(b,"billingFrequency")!;
        if(!["monthly","annual","one_time","custom"].includes(frequency)) throw new SchoolFinanceError("Frequência inválida.",400,"invalid_input");
        idResult=await createSchoolBillingPlan(school,{
          studentId:id(b,"studentId")!,description:str(b,"description")!,
          monthlyAmount:num(b,"monthlyAmount"),discountAmount:b.discountAmount===undefined?0:num(b,"discountAmount"),
          dueDay:num(b,"dueDay"),startsOn:day(b,"startsOn")!,endsOn:day(b,"endsOn",true),
          contractNumber:str(b,"contractNumber",true),billingFrequency:frequency as "monthly"|"annual"|"one_time"|"custom",
        }); break;
      }
      case "approve_billing_plan": idResult=await approveSchoolBillingPlan(school,id(b,"planId")!); break;
      case "schedule_billing_plan_terms": {
        const effectiveMonth=str(b,"effectiveOn")!;
        if(!/^\d{4}-(0[1-9]|1[0-2])$/.test(effectiveMonth)) throw new SchoolFinanceError("A competência deve usar AAAA-MM.",400,"invalid_input");
        idResult=await scheduleSchoolBillingPlanTerms(school,{
          planId:id(b,"planId")!,effectiveOn:effectiveMonth+"-01",
          description:str(b,"description")!,monthlyAmount:num(b,"monthlyAmount"),
          discountAmount:num(b,"discountAmount"),dueDay:num(b,"dueDay"),reason:str(b,"reason")!,
        }); break;
      }
      case "void_charge": idResult=await voidSchoolReceivableCharge(school,{
        chargeId:id(b,"chargeId")!,reason:str(b,"reason")!,
      }); break;
      case "change_billing_plan_status": {
        const planAction=str(b,"planAction")!;
        if(!["suspend","resume","end"].includes(planAction)) throw new SchoolFinanceError("Ação contratual inválida.",400,"invalid_input");
        idResult=await changeSchoolBillingPlanStatus(school,{
          planId:id(b,"planId")!,action:planAction as "suspend"|"resume"|"end",
          effectiveOn:day(b,"effectiveOn",true),reason:str(b,"reason")!,
        }); break;
      }
      case "generate_monthly_charges": {
        const competence=str(b,"competence")!;
        if(!/^\d{4}-\d{2}$/.test(competence)) throw new SchoolFinanceError("Competência deve usar AAAA-MM.",400,"invalid_input");
        idResult=await generateSchoolMonthlyCharges(school,competence+"-01"); break;
      }
      case "record_payment": idResult=await recordSchoolPayment(school,{
        chargeId:id(b,"chargeId")!,amount:num(b,"amount"),paidAt:day(b,"paidAt")!+"T12:00:00.000Z",
        paymentMethod:paymentMethod(b),cashAccountId:id(b,"cashAccountId")!,requestId:id(b,"requestId")!,
        note:str(b,"note",true),
      }); break;
      case "create_vendor": idResult=await createSchoolVendor(school,{
        legalName:str(b,"legalName")!,displayName:str(b,"displayName",true),taxIdentifier:str(b,"taxIdentifier",true),
        email:str(b,"email",true),phone:str(b,"phone",true),
      }); break;
      case "create_payable": idResult=await createSchoolPayable(school,{
        vendorId:id(b,"vendorId",true),categoryId:id(b,"categoryId",true),documentNumber:str(b,"documentNumber",true),
        description:str(b,"description")!,competence:day(b,"competence")!,amount:num(b,"amount"),dueOn:day(b,"dueOn")!,
      }); break;
      case "approve_payable": idResult=await approveSchoolPayable(school,id(b,"payableId")!); break;
      case "settle_payable": idResult=await settleSchoolPayable(school,{
        payableId:id(b,"payableId")!,amount:num(b,"amount"),paidAt:day(b,"paidAt")!+"T12:00:00.000Z",
        paymentMethod:paymentMethod(b),cashAccountId:id(b,"cashAccountId")!,
      }); break;
      case "create_cash_account": {
        const accountType=str(b,"accountType")!;
        if(!["cash","bank","payment_provider","other"].includes(accountType)) throw new SchoolFinanceError("Tipo de conta inválido.",400,"invalid_input");
        idResult=await createSchoolCashAccount(school,{
          code:str(b,"code")!,name:str(b,"name")!,accountType,openingBalance:num(b,"openingBalance"),
          openingBalanceDate:day(b,"openingBalanceDate")!,bankName:str(b,"bankName",true),
          accountReference:str(b,"accountReference",true),
        }); break;
      }
      default: throw new SchoolFinanceError("Ação financeira desconhecida.",400,"invalid_action");
    }
    return NextResponse.json({action,id:idResult},{status:201,headers:{"Cache-Control":"private, no-store"}});
  } catch(error) {
    if(error instanceof SchoolFinanceError) return NextResponse.json({error:error.message,code:error.code},{status:error.status});
    return NextResponse.json({error:"Não foi possível concluir a operação financeira.",code:"internal_error"},{status:500});
  }
}
