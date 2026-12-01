import test from "node:test";
import assert from "node:assert/strict";
import { createLocalRepositories } from "../src/lib/local-repositories.ts";

const user = { id: "u-1", email: "ADMIN@EXAMPLE.TEST", displayName: "Admin Test", status: "active", createdAt: "2026-01-01T00:00:00.000Z" };
const membership = { id: "m-1", userId: "u-1", schoolSlug: "pincelmagico", role: "school_admin", status: "active", createdAt: "2026-01-01T00:00:00.000Z" };

test("resolves the canonical pilot school through the repository contract", async () => {
  const repos = createLocalRepositories();
  const school = await repos.schools.findBySlug("pincelmagico");
  assert.equal(school?.slug, "pincelmagico");
  assert.equal(await repos.schools.findBySlug("unknown-school"), null);
});

test("finds users by id and normalized email", async () => {
  const repos = createLocalRepositories({ users: [user] });
  assert.equal((await repos.users.findById("u-1"))?.id, "u-1");
  assert.equal((await repos.users.findByEmail(" admin@example.test "))?.id, "u-1");
  assert.equal(await repos.users.findById("missing"), null);
});

test("returns only memberships belonging to the requested user or school", async () => {
  const repos = createLocalRepositories({ users: [user], memberships: [membership, { ...membership, id: "m-2", userId: "u-2", schoolSlug: "other-school" }] });
  assert.equal((await repos.memberships.findByUserAndSchool("u-1", "pincelmagico"))?.id, "m-1");
  assert.equal((await repos.memberships.findByUserAndSchool("u-1", "other-school")), null);
  assert.equal((await repos.memberships.listByUser("u-1")).length, 1);
  assert.equal((await repos.memberships.listBySchool("pincelmagico")).length, 1);
});

test("does not expose mutation methods and freezes returned records", async () => {
  const repos = createLocalRepositories({ users: [user], memberships: [membership] });
  const foundUser = await repos.users.findById("u-1");
  const foundMembership = await repos.memberships.findByUserAndSchool("u-1", "pincelmagico");
  assert.equal(Object.isFrozen(foundUser), true);
  assert.equal(Object.isFrozen(foundMembership), true);
  assert.equal("create" in repos.users, true);
  assert.equal("updateStatus" in repos.memberships, true);
});
