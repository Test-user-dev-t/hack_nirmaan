import type { Role } from "./roles";

export interface AuthenticatedUser {
  id: string;
  email: string;
  name: string;
  role: Role;
}

/** Roles that administer accounts and read the audit log. */
export const ADMIN_ROLES: readonly Role[] = ["admin"];

/** Roles that may create projects, plan them and set targets. Ops is read-only here. */
export const MANAGER_ROLES: readonly Role[] = ["partnership"];

/** Roles that may submit and correct progress on a project they can access. */
export const SUBMITTER_ROLES: readonly Role[] = ["ops"];

/** Roles that may review (approve or request changes) on a project they can access. */
export const REVIEWER_ROLES: readonly Role[] = ["partnership"];

/** Roles that may generate and issue donor reports or reply to funders. */
export const REPORT_ROLES: readonly Role[] = ["partnership"];

/** Roles that record funds received from donors. */
export const RECEIPT_ROLES: readonly Role[] = ["partnership"];

/** Roles that check a field update before it reaches the final review. */
export const CHECKER_ROLES: readonly Role[] = ["ops"];

/**
 * If operations has not checked a field update after this many days, the project's partnership
 * manager may do the first check instead, so approvals cannot stall. They then cannot also give
 * the final review of that update.
 */
export const CHECK_ESCALATION_DAYS = 3;
export const ESCALATED_CHECKER_ROLES: readonly Role[] = ["partnership"];
/** Operations and project staff are reminded when a field update has waited this long. */
export const CHECK_REMINDER_DAYS = 2;

/** Roles that check recorded spending against its bill. */
export const EXPENSE_CHECK_ROLES: readonly Role[] = ["partnership"];

/**
 * Roles that set up where and how the work happens: sites, activities and who works at them.
 * These are not funder commitments, so operations may do them.
 */
export const FIELD_SETUP_ROLES: readonly Role[] = ["partnership", "ops"];

/** Roles that may read a programme's roll-up (non-admins only for projects they belong to). */
export const PROGRAM_VIEW_ROLES: readonly Role[] = ["admin", "partnership"];

/** Roles that read across every project without being a member of each. */
export const ORG_WIDE_ROLES: readonly Role[] = ["admin"];

/** Roles that can read partner, grant, review and finance oversight views. */
export const PARTNERSHIP_VIEW_ROLES: readonly Role[] = [...ORG_WIDE_ROLES, ...MANAGER_ROLES];

/** Internal staff roles that can contribute to project discussions and upload evidence. */
export const OPERATIONAL_STAFF_ROLES: readonly Role[] = ["partnership", "ops"];

/** Roles that record project spending. */
export const EXPENSE_ROLES: readonly Role[] = ["ops"];

/** Check whether a user has one of the allowed application roles. */
export function hasRole(
  user: Pick<AuthenticatedUser, "role"> | null | undefined,
  allowedRoles: readonly Role[]
): boolean {
  if (!user) return false;
  return allowedRoles.includes(user.role);
}
