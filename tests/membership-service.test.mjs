import test from "node:test";
import assert from "node:assert/strict";
import { createLocalRepositories } from "../src/lib/local-repositories.ts";
import { inviteSchoolMember, acceptSchoolInvitation, changeSchoolMemberStatus } from "../src/lib/membership-service.ts";

let sequence = 0;
const deps = (repositories) => ({ repositories, createId: () => "generated-" + (++sequence), now: () => "2026-12-01T12:00:00.000Z" });
const admin = { userId: "admin-1", schoolAccess: { authenticatedUserId: "admin-1", requestedSchoolSlug: "pincelmagico", membership: { userId: "admin-1", schoolSlug: "pincelmagico", role: "school_admin", status: "active" } } };

test("school administrator can invite a new member without creating credentials", async () => {
  const repositories = createLocalRepositories(); const result = await inviteSchoolMember(deps(repositories), admin, { schoolSlug: "pincelmagico", email: " NEW@EXAMPLE.TEST ", displayName: "New Person", role: "teacher" });
  assert.equal(result.ok, true); if (!result.ok) return;
  assert.equal(result.value.status, "invited"); assert.equal(result.value.role, "teacher");
  const user = await repositories.users.findById(result.value.userId); assert.equal(user?.status, "disabled"); assert.equal(user?.email, "new@example.test");
});

test("rejects invitations by non-admins and malformed input", async () => {
  const repositories = createLocalRepositories();
  const denied = await inviteSchoolMember(deps(repositories), { ...admin, schoolAccess: { ...admin.schoolAccess, membership: { ...admin.schoolAccess.membership, role: "teacher" } } }, { schoolSlug: "pincelmagico", email: "a@example.test", displayName: "Person", role: "teacher" });
  const invalid = await inviteSchoolMember(deps(repositories), admin, { schoolSlug: "pincelmagico", email: "bad", displayName: "x", role: "teacher" });
  assert.deepEqual(denied, { ok: false, code: "FORBIDDEN" }); assert.deepEqual(invalid, { ok: false, code: "INVALID_INPUT" });
});

test("prevents duplicate school memberships", async () => {
  const repositories = createLocalRepositories(); const input = { schoolSlug: "pincelmagico", email: "same@example.test", displayName: "Same Person", role: "teacher" };
  const first = await inviteSchoolMember(deps(repositories), admin, input); assert.equal(first.ok, true);
  const second = await inviteSchoolMember(deps(repositories), admin, input); assert.deepEqual(second, { ok: false, code: "MEMBERSHIP_EXISTS" });
});

test("invitation acceptance requires the exact verified user and invited state", async () => {
  const repositories = createLocalRepositories(); const created = await inviteSchoolMember(deps(repositories), admin, { schoolSlug: "pincelmagico", email: "person@example.test", displayName: "Person Test", role: "guardian" });
  assert.equal(created.ok, true); if (!created.ok) return;
  assert.deepEqual(await acceptSchoolInvitation(deps(repositories), { membershipId: created.value.id, verifiedUserId: "wrong-user" }), { ok: false, code: "IDENTITY_MISMATCH" });
  const accepted = await acceptSchoolInvitation(deps(repositories), { membershipId: created.value.id, verifiedUserId: created.value.userId });
  assert.equal(accepted.ok, true); if (accepted.ok) assert.equal(accepted.value.status, "active");
  assert.equal((await repositories.users.findById(created.value.userId))?.status, "active");
  assert.deepEqual(await acceptSchoolInvitation(deps(repositories), { membershipId: created.value.id, verifiedUserId: created.value.userId }), { ok: false, code: "INVALID_TRANSITION" });
});

test("administrator can suspend, reactivate and revoke; revoked is terminal", async () => {
  const repositories = createLocalRepositories(); const created = await inviteSchoolMember(deps(repositories), admin, { schoolSlug: "pincelmagico", email: "member@example.test", displayName: "Member Test", role: "teacher" });
  assert.equal(created.ok, true); if (!created.ok) return;
  await acceptSchoolInvitation(deps(repositories), { membershipId: created.value.id, verifiedUserId: created.value.userId });
  const suspended = await changeSchoolMemberStatus(deps(repositories), admin, { membershipId: created.value.id, status: "suspended" });
  assert.equal(suspended.ok, true); if (suspended.ok) assert.equal(suspended.value.status, "suspended");
  await changeSchoolMemberStatus(deps(repositories), admin, { membershipId: created.value.id, status: "active" });
  const revoked = await changeSchoolMemberStatus(deps(repositories), admin, { membershipId: created.value.id, status: "revoked" });
  assert.equal(revoked.ok, true); if (revoked.ok) assert.equal(revoked.value.status, "revoked");
  assert.deepEqual(await changeSchoolMemberStatus(deps(repositories), admin, { membershipId: created.value.id, status: "active" }), { ok: false, code: "INVALID_TRANSITION" });
});

test("administrator cannot change a membership from another tenant", async () => {
  const repositories = createLocalRepositories({ users: [{ id: "u2", email: "u2@example.test", displayName: "Other", status: "disabled", createdAt: "2026-01-01T00:00:00.000Z" }], memberships: [{ id: "m2", userId: "u2", schoolSlug: "other-school", role: "teacher", status: "active", createdAt: "2026-01-01T00:00:00.000Z", updatedAt: "2026-01-01T00:00:00.000Z" }] });
  assert.deepEqual(await changeSchoolMemberStatus(deps(repositories), admin, { membershipId: "m2", status: "suspended" }), { ok: false, code: "FORBIDDEN" });
});
