import { z } from "zod";

/**
 * Nirmaan staff. These are the only roles that pass a `ROLES` check, so every existing internal
 * route stays closed to the two outside roles below.
 */
export const ROLES = ["admin", "partnership", "ops"] as const;
export type StaffRole = (typeof ROLES)[number];

/**
 * People outside the core team, each with their own narrow surface:
 * - field: a field coordinator at one site of one project (/field, /api/field/*)
 * - donor: a read-only contact at a CSR partner (/portal, /api/donor/*)
 */
export const EXTERNAL_ROLES = ["field", "donor"] as const;
export type ExternalRole = (typeof EXTERNAL_ROLES)[number];

/** Every value Better Auth may store in `user.role`. */
export const ALL_ROLES = [...ROLES, ...EXTERNAL_ROLES] as const;
export type Role = (typeof ALL_ROLES)[number];

export const roleSchema = z.enum(ALL_ROLES);
export const staffRoleSchema = z.enum(ROLES);

export const ROLE_LABELS: Record<Role, string> = {
  admin: "Admin",
  partnership: "Partnership manager",
  ops: "Operations manager",
  field: "Field coordinator",
  donor: "Funder contact",
};

export const signInSchema = z.object({
  // Capped to match createPersonSchema below: a password is hashed before it can be rejected, so
  // an uncapped one is work the server does for free on behalf of whoever sent it.
  email: z.string().trim().max(254, "That email address is too long.").email("Please enter a valid email address."),
  password: z
    .string()
    .min(8, "Password must be at least 8 characters.")
    .max(128, "Password must be at most 128 characters."),
});

export type SignInInput = z.infer<typeof signInSchema>;

/** Parse an untrusted role string, falling back to null when invalid. */
export function parseRole(value: unknown): Role | null {
  const result = roleSchema.safeParse(value);
  return result.success ? result.data : null;
}

export function isStaffRole(role: Role): role is StaffRole {
  return (ROLES as readonly string[]).includes(role);
}

/** Where each role lands after signing in. Staff share the dashboard; the others have one surface each. */
export function homePathFor(role: Role): string {
  if (role === "field") return "/field";
  if (role === "donor") return "/portal";
  return "/dashboard";
}

const personIdentityFields = {
  name: z.string().trim().min(1, "Name is required.").max(120),
  email: z.string().trim().toLowerCase().email("Enter a valid email address."),
  password: z.string().min(8, "Password must be at least 8 characters.").max(128),
};

/** Admin form: create a staff user, a field coordinator (scoped to one site), or a funder contact. */
export const createPersonSchema = z.discriminatedUnion("role", [
  z.object({ role: z.literal("admin"), ...personIdentityFields }),
  z.object({ role: z.literal("partnership"), ...personIdentityFields }),
  z.object({ role: z.literal("ops"), ...personIdentityFields }),
  z.object({
    role: z.literal("field"),
    ...personIdentityFields,
    projectId: z.string().trim().min(1, "Choose a project.").max(64),
    siteId: z.string().trim().min(1, "Choose a site.").max(64),
  }),
  z.object({
    role: z.literal("donor"),
    ...personIdentityFields,
    partnerId: z.string().trim().min(1, "Choose a funder.").max(64),
    canSeeFinancials: z.boolean().default(false),
  }),
]);
export type CreatePersonInput = z.input<typeof createPersonSchema>;

export const updateUserRoleSchema = z.object({
  role: staffRoleSchema,
});
export type UpdateUserRoleInput = z.infer<typeof updateUserRoleSchema>;

export const disableUserSchema = z.object({
  reason: z.string().trim().min(1, "Reason is required.").max(500),
});
export type DisableUserInput = z.infer<typeof disableUserSchema>;

export interface StaffMemberSummary {
  id: string;
  name: string;
  email: string;
  role: StaffRole;
  disabledAt: string | null;
  disabledReason: string | null;
  projectCount: number;
  createdAt: string;
}

/** Choices for the admin "add a person" form, and the people already added. */
export interface PeopleOptions {
  sites: { id: string; name: string; projectId: string; projectName: string }[];
  partners: { id: string; name: string }[];
  people: {
    id: string;
    name: string;
    email: string;
    role: ExternalRole;
    /** "Hadapsar school, Digital Learning Centres" or "Sahyog Foundation (can see money)". */
    scope: string;
    contactId?: string;
    disabledAt?: string | null;
  }[];
  staff: StaffMemberSummary[];
}

/** The three lists on the People page. */
export const PEOPLE_KINDS = ["staff", "field", "donor"] as const;
export type PeopleKind = (typeof PEOPLE_KINDS)[number];
export const PEOPLE_STATUSES = ["all", "active", "disabled"] as const;
export type PeopleStatus = (typeof PEOPLE_STATUSES)[number];

/** One row of a People list, a page at a time. */
export interface PeopleDirectoryRow {
  id: string;
  name: string;
  email: string;
  role: Role;
  /** Site and project for a field coordinator, funder for a contact; null for staff. */
  scope: string | null;
  /** Projects a staff member is on; null for field and funder accounts. */
  projectCount: number | null;
  contactId: string | null;
  disabledAt: string | null;
}

export interface PeopleDirectoryResponse {
  rows: PeopleDirectoryRow[];
  page: import("./pagination").PageInfo;
  /** Accounts in each list, before search and status filters. */
  counts: Record<PeopleKind, number>;
}
