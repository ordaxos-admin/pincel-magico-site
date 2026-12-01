export type SchoolRole = "school_admin" | "teacher" | "student" | "guardian";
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
}>;

const SCHOOL_ROLES: readonly SchoolRole[] = ["school_admin", "teacher", "student", "guardian"];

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

/** Domain policy only; it does not authenticate users, retrieve memberships, or replace server session validation and database RLS. */
export function canAccessSchool(context: SchoolAccessContext): boolean {
  const { authenticatedUserId, requestedSchoolSlug, membership } = context;
  if (!authenticatedUserId || !requestedSchoolSlug || !isSchoolMembership(membership)) return false;
  return membership.status === "active" && membership.userId === authenticatedUserId && membership.schoolSlug === requestedSchoolSlug;
}

export function canAdministerSchool(context: SchoolAccessContext): boolean {
  return canAccessSchool(context) && context.membership?.role === "school_admin";
}
