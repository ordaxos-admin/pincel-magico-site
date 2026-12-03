import type { SchoolRole } from "./school-domain.ts";
export type { SchoolRole } from "./school-domain.ts";

export type UserStatus = "active" | "disabled";
export type MembershipStatus = "invited" | "active" | "suspended" | "revoked";
export type PlatformUser = Readonly<{ id: string; email: string; displayName: string; status: UserStatus; createdAt: string; }>;
export type SchoolMembershipRecord = Readonly<{ id: string; userId: string; schoolSlug: string; role: SchoolRole; status: MembershipStatus; createdAt: string; updatedAt: string; }>;
export type SchoolRecord = Readonly<{ slug: string; name: string; status: "pilot" | "active" | "inactive"; locale: "pt-BR"; }>;
export interface SchoolRepository { findBySlug(slug: string): Promise<SchoolRecord | null>; }
export interface UserRepository { findById(id: string): Promise<PlatformUser | null>; findByEmail(email: string): Promise<PlatformUser | null>; create(user: PlatformUser): Promise<PlatformUser>; updateStatus(id: string, status: UserStatus): Promise<PlatformUser | null>; }
export interface MembershipRepository { findById(id: string): Promise<SchoolMembershipRecord | null>; findByUserAndSchool(userId: string, schoolSlug: string): Promise<SchoolMembershipRecord | null>; listByUser(userId: string): Promise<readonly SchoolMembershipRecord[]>; listBySchool(schoolSlug: string): Promise<readonly SchoolMembershipRecord[]>; create(item: SchoolMembershipRecord): Promise<SchoolMembershipRecord>; updateStatus(id: string, status: MembershipStatus, updatedAt: string): Promise<SchoolMembershipRecord | null>; }
export interface PlatformRepositories { schools: SchoolRepository; users: UserRepository; memberships: MembershipRepository; }