import type { MembershipRepository, PlatformRepositories, SchoolMembershipRecord, SchoolRecord, UserRepository, PlatformUser } from "./platform-model";
import { getSchoolBySlug } from "./schools.ts";

/** Volatile local adapter for development only. It is not persistent storage. */
export function createLocalRepositories(seed: { users?: readonly PlatformUser[]; memberships?: readonly SchoolMembershipRecord[]; } = {}): PlatformRepositories {
  const users = new Map(seed.users?.map((user) => [user.id, Object.freeze({ ...user })]) ?? []);
  const memberships = new Map(seed.memberships?.map((item) => [item.id, Object.freeze({ ...item })]) ?? []);
  const schools = { async findBySlug(slug: string): Promise<SchoolRecord | null> {
    const school = getSchoolBySlug(slug);
    return school ? Object.freeze({ slug: school.slug, name: school.name, status: school.status, locale: school.locale }) : null;
  }};
  const userRepository: UserRepository = {
    async findById(id) { return users.get(id) ?? null; },
    async findByEmail(email) { const normalized = email.trim().toLowerCase(); for (const user of users.values()) if (user.email.toLowerCase() === normalized) return user; return null; },
    async create(user) { if (users.has(user.id)) throw new Error("USER_ID_CONFLICT"); if (await this.findByEmail(user.email)) throw new Error("USER_EMAIL_CONFLICT"); const saved = Object.freeze({ ...user }); users.set(saved.id, saved); return saved; },
    async updateStatus(id, status) { const current = users.get(id); if (!current) return null; const updated = Object.freeze({ ...current, status }); users.set(id, updated); return updated; },
  };
  const membershipRepository: MembershipRepository = {
    async findById(id) { return memberships.get(id) ?? null; },
    async findByUserAndSchool(userId, schoolSlug) { for (const item of memberships.values()) if (item.userId === userId && item.schoolSlug === schoolSlug) return item; return null; },
    async listByUser(userId) { return Object.freeze([...memberships.values()].filter((item) => item.userId === userId)); },
    async listBySchool(schoolSlug) { return Object.freeze([...memberships.values()].filter((item) => item.schoolSlug === schoolSlug)); },
    async create(item) { if (memberships.has(item.id)) throw new Error("MEMBERSHIP_ID_CONFLICT"); if (await this.findByUserAndSchool(item.userId, item.schoolSlug)) throw new Error("MEMBERSHIP_EXISTS"); const saved = Object.freeze({ ...item }); memberships.set(saved.id, saved); return saved; },
    async updateStatus(id, status, updatedAt) { const current = memberships.get(id); if (!current) return null; const updated = Object.freeze({ ...current, status, updatedAt }); memberships.set(id, updated); return updated; },
  };
  return Object.freeze({ schools, users: userRepository, memberships: membershipRepository });
}
