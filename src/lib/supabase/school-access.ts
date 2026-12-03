import "server-only";

import { createClient } from "./server";

export const LIVE_SCHOOL_ROLES = [
  "school_admin",
  "secretary",
  "coordinator",
  "teacher",
  "finance",
  "librarian",
  "operations",
  "student",
  "guardian",
] as const;

export type LiveSchoolRole = typeof LIVE_SCHOOL_ROLES[number];

export type LiveSchoolMembership = Readonly<{
  schoolId: string;
  schoolSlug: string;
  userId: string;
  role: LiveSchoolRole;
}>;

function isLiveSchoolRole(value: unknown): value is LiveSchoolRole {
  return typeof value === "string" &&
    (LIVE_SCHOOL_ROLES as readonly string[]).includes(value);
}

/**
 * Resolves access only from a verified Supabase JWT and the canonical membership row.
 * Route names, query params, user_metadata and client-side role values are never trusted.
 */
export async function getSchoolMembership(
  schoolSlug: string,
): Promise<LiveSchoolMembership | null> {
  const supabase = await createClient();
  const { data: claimsData, error: claimsError } = await supabase.auth.getClaims();
  const userId = claimsData?.claims?.sub;

  if (claimsError || typeof userId !== "string" || !userId) return null;

  const { data: school, error: schoolError } = await supabase
    .from("schools")
    .select("id, slug")
    .eq("slug", schoolSlug)
    .maybeSingle();

  if (schoolError || !school) return null;

  const { data: membership, error: membershipError } = await supabase
    .from("school_memberships")
    .select("role, status")
    .eq("school_id", school.id)
    .eq("user_id", userId)
    .eq("status", "active")
    .maybeSingle();

  if (membershipError || !membership || !isLiveSchoolRole(membership.role)) {
    return null;
  }

  return Object.freeze({
    schoolId: school.id,
    schoolSlug: school.slug,
    userId,
    role: membership.role,
  });
}

export async function hasSchoolAreaAccess(
  schoolSlug: string,
  requiredRole: LiveSchoolRole,
): Promise<boolean> {
  const membership = await getSchoolMembership(schoolSlug);
  return Boolean(membership && membership.role === requiredRole);
}
