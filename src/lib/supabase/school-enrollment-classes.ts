import "server-only";

import { createClient } from "./server";
import { getSchoolMembership } from "./school-access";
import { SchoolEnrollmentServiceError } from "./school-enrollment";

export type SchoolEnrollmentClassOption = Readonly<{
  id: string;
  name: string;
  section: string;
  shift: string;
  room: string | null;
  capacity: number | null;
  occupied: number;
  availableSpots: number | null;
  full: boolean;
}>;

function assertEnrollmentManager(role: string) {
  if (role !== "school_admin" && role !== "secretary") {
    throw new SchoolEnrollmentServiceError(
      "Somente Direção e Secretaria podem consultar turmas para matrícula.",
      403,
      "forbidden",
    );
  }
}

/**
 * Returns only active classes matching the enrollment's school year and stage.
 * Occupancy is derived from dated active placements using the same overlap
 * interval as the confirmation transaction, excluding the current student.
 */
export async function listSchoolEnrollmentClasses(
  schoolSlug: string,
  enrollmentId: string,
): Promise<readonly SchoolEnrollmentClassOption[]> {
  const membership = await getSchoolMembership(schoolSlug);
  if (!membership) {
    throw new SchoolEnrollmentServiceError(
      "Sessão ou vínculo escolar ativo não encontrado.",
      401,
      "unauthorized",
    );
  }
  assertEnrollmentManager(membership.role);

  const supabase = await createClient();
  const { data: enrollment, error: enrollmentError } = await supabase
    .from("enrollments")
    .select("id, academic_year_id, education_stage_id, student_id")
    .eq("school_id", membership.schoolId)
    .eq("id", enrollmentId)
    .maybeSingle();

  if (enrollmentError || !enrollment) {
    throw new SchoolEnrollmentServiceError(
      "Matrícula não encontrada nesta escola.",
      404,
      "enrollment_not_found",
    );
  }

  const { data: academicYear, error: academicYearError } = await supabase
    .from("academic_years")
    .select("starts_on, ends_on")
    .eq("school_id", membership.schoolId)
    .eq("id", enrollment.academic_year_id)
    .maybeSingle();

  if (academicYearError || !academicYear) {
    throw new SchoolEnrollmentServiceError(
      "Não foi possível localizar o ano letivo desta matrícula.",
      503,
      "enrollment_academic_year_failed",
    );
  }

  const { data: classes, error: classesError } = await supabase
    .from("school_classes")
    .select("id, name, section, shift, room, capacity")
    .eq("school_id", membership.schoolId)
    .eq("academic_year_id", enrollment.academic_year_id)
    .eq("education_stage_id", enrollment.education_stage_id)
    .eq("status", "active")
    .order("name", { ascending: true })
    .order("section", { ascending: true });

  if (classesError) {
    throw new SchoolEnrollmentServiceError(
      "Não foi possível carregar as turmas compatíveis com esta matrícula.",
      503,
      "enrollment_classes_failed",
    );
  }

  const classIds = (classes ?? []).map((item) => String(item.id));
  const { data: placements, error: placementsError } = classIds.length
    ? await supabase
        .from("student_class_enrollments")
        .select("class_id, student_id, starts_on, ends_on")
        .eq("school_id", membership.schoolId)
        .eq("status", "active")
        .in("class_id", classIds)
    : { data: [], error: null };

  if (placementsError) {
    throw new SchoolEnrollmentServiceError(
      "Não foi possível calcular a ocupação das turmas.",
      503,
      "enrollment_class_capacity_failed",
    );
  }

  const occupiedByClass = new Map<string, number>();
  for (const placement of placements ?? []) {
    const overlapsAcademicYear = String(placement.starts_on) <= academicYear.ends_on &&
      (placement.ends_on === null || String(placement.ends_on) >= academicYear.starts_on);
    const belongsToOtherStudent = !enrollment.student_id ||
      String(placement.student_id) !== String(enrollment.student_id);
    if (!overlapsAcademicYear || !belongsToOtherStudent) continue;

    const classId = String(placement.class_id);
    occupiedByClass.set(classId, (occupiedByClass.get(classId) ?? 0) + 1);
  }

  return Object.freeze((classes ?? []).map((item) => {
    const capacity = typeof item.capacity === "number" ? item.capacity : null;
    const occupied = occupiedByClass.get(String(item.id)) ?? 0;
    return Object.freeze({
      id: String(item.id),
      name: String(item.name),
      section: String(item.section ?? ""),
      shift: String(item.shift),
      room: typeof item.room === "string" ? item.room : null,
      capacity,
      occupied,
      availableSpots: capacity === null ? null : Math.max(0, capacity - occupied),
      full: capacity !== null && occupied >= capacity,
    });
  }));
}
