import { NextResponse, type NextRequest } from "next/server";
import {
  getSchoolAttendanceClassOptions,
  getSchoolClassAttendanceWorkspace,
  saveSchoolClassAttendance,
  SchoolAttendanceError,
  type SchoolAttendanceRowInput,
} from "@/lib/supabase/school-attendance";
import { getSchoolBySlug } from "@/lib/schools";
import { isSupabaseConfigured } from "@/lib/supabase/config";

type RouteProps = { params: Promise<{ school: string }> };
type Body = Record<string, unknown>;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const TIME = /^(?:[01]\d|2[0-3]):[0-5]\d$/;
const STATUSES = new Set(["present","absent","excused_absence","late"]);

function bodyRecord(value: unknown): Body {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new SchoolAttendanceError("Corpo da solicitação inválido.",400,"invalid_input");
  }
  return value as Body;
}

function requiredString(body: Body,key: string,max = 180): string {
  const value = body[key];
  if (typeof value !== "string" || !value.trim() || value.trim().length>max) {
    throw new SchoolAttendanceError("Campo "+key+" inválido.",400,"invalid_input");
  }
  return value.trim();
}

function requiredUuid(body: Body,key: string): string {
  const value = requiredString(body,key,64);
  if (!UUID.test(value)) throw new SchoolAttendanceError("Identificador "+key+" inválido.",400,"invalid_input");
  return value;
}

function optionalUuid(body: Body,key: string): string | null {
  if (body[key] === null || body[key] === undefined || body[key] === "") return null;
  return requiredUuid(body,key);
}

function requiredDate(body: Body,key: string): string {
  const value=requiredString(body,key,10);
  if (!DATE.test(value)) throw new SchoolAttendanceError("Data inválida.",400,"invalid_input");
  const parsed=new Date(value+"T00:00:00.000Z");
  if (!Number.isFinite(parsed.getTime()) || parsed.toISOString().slice(0,10)!==value) {
    throw new SchoolAttendanceError("Data inválida.",400,"invalid_input");
  }
  return value;
}

function requiredTime(body: Body,key: string): string {
  const value=requiredString(body,key,5);
  if (!TIME.test(value)) throw new SchoolAttendanceError("Horário inválido.",400,"invalid_input");
  return value;
}

function optionalText(body: Body,key: string,max: number): string | null {
  const value=body[key];
  if (value === null || value === undefined || value === "") return null;
  if (typeof value !== "string" || value.trim().length>max) {
    throw new SchoolAttendanceError("Campo "+key+" inválido.",400,"invalid_input");
  }
  return value.trim() || null;
}

function parseAttendanceRows(value: unknown): readonly SchoolAttendanceRowInput[] {
  if (!Array.isArray(value) || value.length<1 || value.length>200) {
    throw new SchoolAttendanceError("A chamada deve conter de 1 a 200 estudantes.",400,"invalid_attendance_rows");
  }
  return value.map((raw,index) => {
    if (typeof raw !== "object" || raw === null || Array.isArray(raw)) {
      throw new SchoolAttendanceError("Registro de frequência "+(index+1)+" inválido.",400,"invalid_attendance_rows");
    }
    const row=raw as Body;
    const studentId=requiredUuid(row,"studentId");
    const status=requiredString(row,"status",24);
    const minutesPresent=row.minutesPresent;
    if (!STATUSES.has(status) || typeof minutesPresent!=="number" ||
        !Number.isSafeInteger(minutesPresent) || minutesPresent<0 || minutesPresent>480) {
      throw new SchoolAttendanceError("Situação ou minutos do estudante "+(index+1)+" inválidos.",400,"invalid_attendance_rows");
    }
    return {
      studentId,
      status: status as SchoolAttendanceRowInput["status"],
      minutesPresent,
      justification: optionalText(row,"justification",500),
      correctionReason: optionalText(row,"correctionReason",500),
    };
  });
}

function handleError(error: unknown) {
  if (error instanceof SchoolAttendanceError) {
    return NextResponse.json({error:error.message,code:error.code},{status:error.status});
  }
  return NextResponse.json(
    {error:"Não foi possível concluir a operação de frequência.",code:"internal_error"},
    {status:500},
  );
}

function unavailable() {
  return NextResponse.json(
    {error:"A base oficial da escola ainda não foi configurada.",code:"supabase_not_configured"},
    {status:503,headers:{"Cache-Control":"private, no-store"}},
  );
}

export async function GET(request: NextRequest,{params}: RouteProps) {
  try {
    const {school}=await params;
    if (!getSchoolBySlug(school)) {
      return NextResponse.json({error:"Escola não encontrada.",code:"school_not_found"},{status:404});
    }
    if (!isSupabaseConfigured()) return unavailable();

    const date=request.nextUrl.searchParams.get("date") ?? "";
    if (!DATE.test(date)) {
      throw new SchoolAttendanceError("Informe a data da chamada.",400,"invalid_session_date");
    }
    const classId=request.nextUrl.searchParams.get("classId");
    if (classId) {
      if (!UUID.test(classId)) throw new SchoolAttendanceError("Turma inválida.",400,"invalid_class_id");
      const workspace=await getSchoolClassAttendanceWorkspace(school,classId,date);
      return NextResponse.json({workspace},{headers:{"Cache-Control":"private, no-store"}});
    }
    const classes=await getSchoolAttendanceClassOptions(school,date);
    return NextResponse.json({classes},{headers:{"Cache-Control":"private, no-store"}});
  } catch(error) {
    return handleError(error);
  }
}

export async function POST(request: NextRequest,{params}: RouteProps) {
  try {
    const {school}=await params;
    if (!getSchoolBySlug(school)) {
      return NextResponse.json({error:"Escola não encontrada.",code:"school_not_found"},{status:404});
    }
    if (!isSupabaseConfigured()) return unavailable();

    const body=bodyRecord(await request.json().catch(()=>null));
    const result=await saveSchoolClassAttendance(school,{
      classId:requiredUuid(body,"classId"),
      classSubjectId:requiredUuid(body,"classSubjectId"),
      teacherStaffId:optionalUuid(body,"teacherStaffId"),
      academicTermId:requiredUuid(body,"academicTermId"),
      sessionDate:requiredDate(body,"sessionDate"),
      startsAt:requiredTime(body,"startsAt"),
      endsAt:requiredTime(body,"endsAt"),
      records:parseAttendanceRows(body.records),
    });
    return NextResponse.json({result},{status:201,headers:{"Cache-Control":"private, no-store"}});
  } catch(error) {
    return handleError(error);
  }
}
