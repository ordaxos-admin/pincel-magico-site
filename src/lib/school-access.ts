import { SCHOOL_ROLES, type SchoolRole } from "./school-domain.ts";
export type { SchoolRole } from "./school-domain.ts";

export type MembershipStatus = "invited" | "active" | "suspended" | "revoked";

export type SchoolMembership = Readonly<{
  userId: string;
  schoolSlug: string;
  role: SchoolRole;
  status: MembershipStatus;
}>;

export type SchoolAccessContext = Readonly<{
  authenticatedUserId: string | null;
  requestedSchoolSlug: string;
  membership: SchoolMembership | null;
  assignedClassIds?: readonly string[];
  studentProfileIds?: readonly string[];
  linkedStudentIds?: readonly string[];
}>;

export type SchoolPermission =
  | "dashboard.read"
  | "school.info.read"
  | "school.settings.manage"
  | "members.read"
  | "members.manage"
  | "students.read"
  | "students.manage"
  | "students.self.read"
  | "students.linked.read"
  | "students.library.read"
  | "classes.read"
  | "classes.manage"
  | "attendance.read"
  | "attendance.manage"
  | "attendance.self.read"
  | "attendance.linked.read"
  | "pedagogy.read"
  | "pedagogy.manage"
  | "assignments.read"
  | "assignments.manage"
  | "assignments.self.read"
  | "assignments.linked.read"
  | "enrollments.read"
  | "enrollments.manage"
  | "documents.read"
  | "documents.manage"
  | "documents.linked.read"
  | "finance.read"
  | "finance.manage"
  | "finance.linked.read"
  | "academic.subjects.read"
  | "academic.subjects.manage"
  | "academic.assessments.read"
  | "academic.assessments.manage"
  | "academic.grades.read"
  | "academic.grades.manage"
  | "academic.report.read"
  | "academic.report.self.read"
  | "academic.report.linked.read"
  | "library.read"
  | "library.manage"
  | "assets.read"
  | "assets.manage"
  | "communications.read"
  | "communications.publish"
  | "communications.send"
  | "reports.read";

export type SchoolResourceScope = Readonly<{
  classId?: string;
  studentId?: string;
}>;

const ALL_PERMISSIONS: readonly SchoolPermission[] = [
  "dashboard.read", "school.info.read", "school.settings.manage",
  "members.read", "members.manage", "students.read", "students.manage",
  "students.self.read", "students.linked.read", "students.library.read",
  "classes.read", "classes.manage", "attendance.read", "attendance.manage",
  "attendance.self.read", "attendance.linked.read", "pedagogy.read",
  "pedagogy.manage", "assignments.read", "assignments.manage",
  "assignments.self.read", "assignments.linked.read", "enrollments.read",
  "enrollments.manage", "documents.read", "documents.manage",
  "documents.linked.read", "finance.read", "finance.manage",
  "finance.linked.read", "academic.subjects.read", "academic.subjects.manage",
  "academic.assessments.read", "academic.assessments.manage",
  "academic.grades.read", "academic.grades.manage", "academic.report.read",
  "academic.report.self.read", "academic.report.linked.read", "library.read", "library.manage",
  "assets.read", "assets.manage", "communications.read",
  "communications.publish", "communications.send", "reports.read",
];

const ROLE_PERMISSIONS: Record<SchoolRole, ReadonlySet<SchoolPermission>> = {
  school_admin: new Set(ALL_PERMISSIONS),
  secretary: new Set([
    "dashboard.read", "members.read", "students.read", "students.manage",
    "classes.read", "attendance.read", "attendance.manage",
    "enrollments.read", "enrollments.manage", "documents.read",
    "documents.manage", "academic.subjects.read", "academic.report.read", "communications.read", "communications.publish",
    "reports.read",
  ]),
  coordinator: new Set([
    "dashboard.read", "students.read", "classes.read", "classes.manage",
    "academic.subjects.read", "academic.subjects.manage",
    "attendance.read", "attendance.manage", "pedagogy.read", "pedagogy.manage",
    "assignments.read", "assignments.manage", "academic.assessments.read",
    "academic.assessments.manage", "academic.grades.read", "academic.grades.manage",
    "academic.report.read", "communications.read", "communications.publish", "reports.read",
  ]),
  teacher: new Set([
    "dashboard.read", "students.read", "classes.read", "attendance.read",
    "academic.subjects.read",
    "attendance.manage", "pedagogy.read", "pedagogy.manage",
    "assignments.read", "assignments.manage", "academic.assessments.read",
    "academic.assessments.manage", "academic.grades.read", "academic.grades.manage",
    "academic.report.read", "communications.read", "communications.publish",
  ]),
  finance: new Set([
    "dashboard.read", "finance.read", "finance.manage", "reports.read",
  ]),
  librarian: new Set([
    "dashboard.read", "students.library.read", "library.read", "library.manage",
  ]),
  operations: new Set([
    "dashboard.read", "assets.read", "assets.manage",
  ]),
  student: new Set([
    "dashboard.read", "school.info.read", "students.self.read",
    "attendance.self.read", "assignments.self.read", "academic.report.self.read", "communications.read",
  ]),
  guardian: new Set([
    "dashboard.read", "school.info.read", "students.linked.read",
    "attendance.linked.read", "assignments.linked.read", "finance.linked.read",
    "documents.linked.read", "academic.report.linked.read", "communications.read", "communications.send",
  ]),
};

const CLASS_SCOPED_PERMISSIONS = new Set<SchoolPermission>([
  "students.read", "attendance.read", "attendance.manage",
  "pedagogy.read", "pedagogy.manage", "assignments.read",
  "assignments.manage", "academic.assessments.read", "academic.assessments.manage",
  "academic.grades.read", "academic.grades.manage", "academic.report.read", "communications.publish",
]);
const SELF_OR_LINKED_PERMISSIONS = new Set<SchoolPermission>([
  "students.self.read", "students.linked.read",
  "attendance.self.read", "attendance.linked.read",
  "assignments.self.read", "assignments.linked.read",
  "documents.linked.read", "finance.linked.read",
  "academic.report.self.read", "academic.report.linked.read",
]);

/** Reject malformed data at the boundary before evaluating any permission. */
export function isSchoolMembership(value: unknown): value is SchoolMembership {
  if (!value || typeof value !== "object") return false;
  const item = value as Record<string, unknown>;
  return (
    typeof item.userId === "string" && item.userId.length > 0 &&
    typeof item.schoolSlug === "string" && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(item.schoolSlug) &&
    typeof item.role === "string" && SCHOOL_ROLES.includes(item.role as SchoolRole) &&
    ["invited", "active", "suspended", "revoked"].includes(String(item.status))
  );
}

/** Domain policy only; it does not authenticate users or replace database RLS. */
export function canAccessSchool(context: SchoolAccessContext): boolean {
  const { authenticatedUserId, requestedSchoolSlug, membership } = context;
  if (!authenticatedUserId || !requestedSchoolSlug || !isSchoolMembership(membership)) return false;
  return membership.status === "active" &&
    membership.userId === authenticatedUserId &&
    membership.schoolSlug === requestedSchoolSlug;
}

export function canAdministerSchool(context: SchoolAccessContext): boolean {
  return canAccessSchool(context) && context.membership?.role === "school_admin";
}

/**
 * Evaluates a permission for one school and, where necessary, one assigned class
 * or linked student. Sensitive guardian/student reads fail closed without an
 * explicit student scope. Database RLS remains the production enforcement layer.
 */
export function canPerformSchoolAction(
  context: SchoolAccessContext,
  permission: SchoolPermission,
  scope: SchoolResourceScope = {},
): boolean {
  if (!canAccessSchool(context) || !context.membership) return false;
  const role = context.membership.role;
  if (!ROLE_PERMISSIONS[role].has(permission)) return false;

  if (SELF_OR_LINKED_PERMISSIONS.has(permission)) {
    if (!scope.studentId) return false;
    if (role === "student") {
      if (!permission.includes(".self.")) return false;
      return context.studentProfileIds?.includes(scope.studentId) ?? false;
    }
    if (role === "guardian") {
      if (!permission.includes(".linked.")) return false;
      return context.linkedStudentIds?.includes(scope.studentId) ?? false;
    }
    return false;
  }

  if ((role === "teacher" || role === "coordinator") &&
      CLASS_SCOPED_PERMISSIONS.has(permission)) {
    if (!scope.classId) return false;
    return context.assignedClassIds?.includes(scope.classId) ?? false;
  }

  return true;
}