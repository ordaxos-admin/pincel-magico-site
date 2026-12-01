import test from "node:test";
import assert from "node:assert/strict";
import { canAccessSchool, canAdministerSchool, isSchoolMembership } from "../src/lib/school-access.ts";

const teacher = { userId: "user-1", schoolSlug: "pincelmagico", role: "teacher", status: "active" };
const context = (overrides = {}) => ({ authenticatedUserId: "user-1", requestedSchoolSlug: "pincelmagico", membership: teacher, ...overrides });

test("allows an authenticated user with an active membership in the requested school", () => assert.equal(canAccessSchool(context()), true));
test("denies a membership from another school", () => assert.equal(canAccessSchool(context({ requestedSchoolSlug: "another-school" })), false));
test("denies a membership from another user", () => assert.equal(canAccessSchool(context({ authenticatedUserId: "user-2" })), false));
test("denies missing identity or membership", () => { assert.equal(canAccessSchool(context({ authenticatedUserId: null })), false); assert.equal(canAccessSchool(context({ membership: null })), false); });
test("denies invited, suspended and revoked memberships", () => { for (const status of ["invited", "suspended", "revoked"]) assert.equal(canAccessSchool(context({ membership: { ...teacher, status } })), false); });
test("only an active school administrator can administer their own school", () => { const admin = { ...teacher, role: "school_admin" }; assert.equal(canAdministerSchool(context({ membership: admin })), true); assert.equal(canAdministerSchool(context()), false); assert.equal(canAdministerSchool(context({ membership: { ...admin, status: "suspended" } })), false); });
test("rejects unknown roles and malformed membership shapes", () => { assert.equal(isSchoolMembership({ ...teacher, role: "platform_owner" }), false); assert.equal(isSchoolMembership({ ...teacher, schoolSlug: "../other" }), false); assert.equal(isSchoolMembership({ ...teacher, userId: "" }), false); assert.equal(canAccessSchool(context({ membership: { ...teacher, role: "platform_owner" } })), false); });
test("rejects missing or invalid membership status", () => { const { status, ...missing } = teacher; assert.equal(isSchoolMembership(missing), false); assert.equal(isSchoolMembership({ ...teacher, status: "enabled" }), false); });
test("rejects malformed requested tenant identifiers", () => { for (const slug of ["../pincelmagico", "pincelmagico/", "__proto__", ""]) assert.equal(canAccessSchool(context({ requestedSchoolSlug: slug })), false); });
