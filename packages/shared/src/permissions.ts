import type { Role } from "./roles";

export interface AuthenticatedUser {
  id: string;
  email: string;
  name: string;
  role: Role;
}

/** Roles that administer users, project assignments, and audit logs. */
export const ADMIN_ROLES: readonly Role[] = ["admin"];

/** Roles that may create projects, plan them and set targets. Ops is read-only here. */
export const MANAGER_ROLES: readonly Role[] = ["admin", "partnership"];

/** Roles that may submit and correct progress on a project they can access. */
export const SUBMITTER_ROLES: readonly Role[] = ["admin", "ops"];

/** Roles that may review (approve or request changes) on a project they can access. */
export const REVIEWER_ROLES: readonly Role[] = ["admin", "partnership"];

/** Roles that may preview and generate donor reports. Every project member can read them. */
export const REPORT_ROLES: readonly Role[] = ["admin", "partnership"];

/** Roles that record funds received from donors. */
export const RECEIPT_ROLES: readonly Role[] = ["admin", "partnership"];

/** Roles that record project spending. */
export const EXPENSE_ROLES: readonly Role[] = ["admin", "ops"];

/** Check whether a user has one of the allowed application roles. */
export function hasRole(
  user: Pick<AuthenticatedUser, "role"> | null | undefined,
  allowedRoles: readonly Role[]
): boolean {
  if (!user) return false;
  return allowedRoles.includes(user.role);
}
