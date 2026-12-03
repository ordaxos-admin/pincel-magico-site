import { SCHOOL_ROLES } from "./school-domain.ts";
import type { PlatformRepositories, SchoolRole, SchoolMembershipRecord } from "./platform-model";
import { canAdministerSchool, type SchoolAccessContext } from "./school-access.ts";

export type ServiceErrorCode = "FORBIDDEN" | "SCHOOL_NOT_FOUND" | "INVALID_INPUT" | "MEMBERSHIP_EXISTS" | "MEMBERSHIP_NOT_FOUND" | "INVALID_TRANSITION" | "IDENTITY_MISMATCH";
export type ServiceResult<T> = { ok: true; value: T } | { ok: false; code: ServiceErrorCode };
export type TrustedActor = Readonly<{ userId: string; schoolAccess: SchoolAccessContext }>; 
export type ServiceDependencies = Readonly<{ repositories: PlatformRepositories; createId: () => string; now: () => string; }>; 

function allowed(actor: TrustedActor, schoolSlug: string): boolean {
  return actor.userId === actor.schoolAccess.authenticatedUserId && actor.schoolAccess.requestedSchoolSlug === schoolSlug && canAdministerSchool(actor.schoolAccess);
}
function validEmail(email: string): boolean { return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email); }
function validName(name: string): boolean { return name.trim().length >= 2 && name.trim().length <= 120; }

/** Creates an invitation record only. It does not send email or create login credentials. */
export async function inviteSchoolMember(deps: ServiceDependencies, actor: TrustedActor, input: { schoolSlug: string; email: string; displayName: string; role: SchoolRole }): Promise<ServiceResult<SchoolMembershipRecord>> {
  const email = input.email.trim().toLowerCase();
  const displayName = input.displayName.trim();
  if (!allowed(actor, input.schoolSlug)) return { ok: false, code: "FORBIDDEN" };
  if (!validEmail(email) || !validName(displayName) || !SCHOOL_ROLES.includes(input.role)) return { ok: false, code: "INVALID_INPUT" };
  const school = await deps.repositories.schools.findBySlug(input.schoolSlug);
  if (!school) return { ok: false, code: "SCHOOL_NOT_FOUND" };
  const existingUser = await deps.repositories.users.findByEmail(email);
  if (existingUser && await deps.repositories.memberships.findByUserAndSchool(existingUser.id, school.slug)) return { ok: false, code: "MEMBERSHIP_EXISTS" };
  const timestamp = deps.now();
  const user = existingUser ?? await deps.repositories.users.create({ id: deps.createId(), email, displayName, status: "disabled", createdAt: timestamp });
  const membership: SchoolMembershipRecord = { id: deps.createId(), userId: user.id, schoolSlug: school.slug, role: input.role, status: "invited", createdAt: timestamp, updatedAt: timestamp };
  try { return { ok: true, value: await deps.repositories.memberships.create(membership) }; }
  catch (error) { if (error instanceof Error && error.message === "MEMBERSHIP_EXISTS") return { ok: false, code: "MEMBERSHIP_EXISTS" }; throw error; }
}

/** Activates only the exact invited user after a trusted identity provider confirms that identity. */
export async function acceptSchoolInvitation(deps: ServiceDependencies, input: { membershipId: string; verifiedUserId: string }): Promise<ServiceResult<SchoolMembershipRecord>> {
  if (!input.membershipId || !input.verifiedUserId) return { ok: false, code: "INVALID_INPUT" };
  const membership = await deps.repositories.memberships.findById(input.membershipId);
  if (!membership) return { ok: false, code: "MEMBERSHIP_NOT_FOUND" };
  if (membership.userId !== input.verifiedUserId) return { ok: false, code: "IDENTITY_MISMATCH" };
  if (membership.status !== "invited") return { ok: false, code: "INVALID_TRANSITION" };
  const updated = await deps.repositories.memberships.updateStatus(membership.id, "active", deps.now());
  if (!updated) return { ok: false, code: "MEMBERSHIP_NOT_FOUND" };
  await deps.repositories.users.updateStatus(input.verifiedUserId, "active");
  return { ok: true, value: updated };
}

/** School administrators can suspend or revoke memberships in their own school. */
export async function changeSchoolMemberStatus(deps: ServiceDependencies, actor: TrustedActor, input: { membershipId: string; status: "suspended" | "revoked" | "active" }): Promise<ServiceResult<SchoolMembershipRecord>> {
  const membership = await deps.repositories.memberships.findById(input.membershipId);
  if (!membership) return { ok: false, code: "MEMBERSHIP_NOT_FOUND" };
  if (!allowed(actor, membership.schoolSlug)) return { ok: false, code: "FORBIDDEN" };
  const transitions: Record<string, readonly string[]> = { invited: ["revoked"], active: ["suspended", "revoked"], suspended: ["active", "revoked"], revoked: [] };
  if (!transitions[membership.status]?.includes(input.status)) return { ok: false, code: "INVALID_TRANSITION" };
  const updated = await deps.repositories.memberships.updateStatus(membership.id, input.status, deps.now());
  return updated ? { ok: true, value: updated } : { ok: false, code: "MEMBERSHIP_NOT_FOUND" };
}
