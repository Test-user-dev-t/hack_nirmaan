import type { Role } from "./roles";

export interface AuthenticatedUser {
  id: string;
  email: string;
  name: string;
  role: Role;
}

/** Partnerships owns project setup and donor commitments. Admin is read-only. */
export const MANAGER_ROLES: readonly Role[] = ["partnership"];

/** Operations owns delivery plans and line items; Partnerships may also maintain them. */
export const ACTIVITY_PLANNER_ROLES: readonly Role[] = ["ops", "partnership"];
export const OPERATIONS_ROLES: readonly Role[] = ["ops", "field"];

/** Roles that may submit and correct progress on a project they can access. */
export const SUBMITTER_ROLES: readonly Role[] = ["ops", "field"];

/** Roles that may review (approve or request changes) on a project they can access. */
export const REVIEWER_ROLES: readonly Role[] = ["partnership"];
/** Admin can inspect the review queue, but only Partnerships may make decisions. */
export const REVIEW_QUEUE_ROLES: readonly Role[] = ["admin", "partnership"];

/** Roles that may preview and generate donor reports. Every project member can read them. */
export const REPORT_ROLES: readonly Role[] = ["partnership"];

/** Roles that record funds received from donors. */
export const RECEIPT_ROLES: readonly Role[] = ["partnership"];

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
