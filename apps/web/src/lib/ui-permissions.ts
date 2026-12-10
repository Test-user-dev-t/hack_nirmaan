import {
  CHECKER_ROLES,
  ESCALATED_CHECKER_ROLES,
  EXPENSE_CHECK_ROLES,
  EXPENSE_ROLES,
  REVIEWER_ROLES,
  SUBMITTER_ROLES,
  hasRole,
  type AuthenticatedUser,
} from "@nirman/shared";

/**
 * UI-level governance separation: Admin stays read-only oversight/escalation and
 * user/audit administration in the web app, without day-to-day review, check,
 * submission, or verification action buttons (API rules remain unchanged).
 */
export function isOversightAdmin(user: Pick<AuthenticatedUser, "role">): boolean {
  return user.role === "admin";
}

/** Final KPI submission review (Approve / Request changes). */
export function canReviewInUi(user: Pick<AuthenticatedUser, "role">): boolean {
  return !isOversightAdmin(user) && hasRole(user, REVIEWER_ROLES);
}

/** Staff progress submission / correction. */
export function canSubmitInUi(user: Pick<AuthenticatedUser, "role">): boolean {
  return !isOversightAdmin(user) && hasRole(user, SUBMITTER_ROLES);
}

/** Field-update first check (Ops normally; Partnership after escalation delay). */
export function canCheckFieldInUi(user: Pick<AuthenticatedUser, "role">, escalated?: boolean): boolean {
  if (isOversightAdmin(user)) return false;
  if (hasRole(user, CHECKER_ROLES)) return true;
  return Boolean(escalated) && hasRole(user, ESCALATED_CHECKER_ROLES);
}

/** Bill verification / query on recorded expenses. */
export function canCheckExpensesInUi(user: Pick<AuthenticatedUser, "role">): boolean {
  return !isOversightAdmin(user) && hasRole(user, EXPENSE_CHECK_ROLES);
}

/** Recording or correcting project spending entries. */
export function canSpendInUi(user: Pick<AuthenticatedUser, "role">): boolean {
  return !isOversightAdmin(user) && hasRole(user, EXPENSE_ROLES);
}
