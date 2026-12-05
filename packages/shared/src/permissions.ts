import type { Role } from "./roles";

export interface AuthenticatedUser {
  id: string;
  email: string;
  name: string;
  role: Role;
}

/** Roles that may create projects, plan them and set targets. Ops is read-only here. */
export const MANAGER_ROLES: readonly Role[] = ["admin", "partnership"];

/** Check whether a user has one of the allowed application roles. */
export function hasRole(
  user: Pick<AuthenticatedUser, "role"> | null | undefined,
  allowedRoles: readonly Role[]
): boolean {
  if (!user) return false;
  return allowedRoles.includes(user.role);
}
