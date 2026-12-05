import type { Role } from "./validation";

export interface AuthenticatedUser {
  id: string;
  email: string;
  name: string;
  role: Role;
}

/**
 * PLACEHOLDER until issue #6 adds the `project_members` table in Prisma.
 * Never defaults to true; callers must supply explicit membership rows from the server.
 */
export interface ProjectMembership {
  userId: string;
  projectId: string;
}

/** Error thrown when an unauthenticated or unauthorized user attempts an action. */
export class AuthorizationError extends Error {
  public readonly statusCode: number;

  constructor(message: string, statusCode: 401 | 403 = 403) {
    super(message);
    this.name = "AuthorizationError";
    this.statusCode = statusCode;
  }
}

/** Check whether a user has one of the allowed application roles. */
export function hasRole(
  user: Pick<AuthenticatedUser, "role"> | null | undefined,
  allowedRoles: readonly Role[]
): boolean {
  if (!user) return false;
  return allowedRoles.includes(user.role);
}

/** Enforce authentication and role membership on the server. */
export function assertHasRole(
  user: AuthenticatedUser | null | undefined,
  allowedRoles: readonly Role[]
): asserts user is AuthenticatedUser {
  if (!user) {
    throw new AuthorizationError("Authentication required.", 401);
  }
  if (!allowedRoles.includes(user.role)) {
    throw new AuthorizationError(
      `Role '${user.role}' is not permitted to perform this action.`,
      403
    );
  }
}

/**
 * PLACEHOLDER until issue #6 queries `project_members` in Postgres.
 * Returns true only when an explicit matching membership record is present; never defaults to true.
 */
export function isProjectMember(
  userId: string,
  projectId: string,
  memberships: readonly ProjectMembership[]
): boolean {
  return memberships.some(
    (membership) =>
      membership.userId === userId && membership.projectId === projectId
  );
}

/**
 * Enforce both role permission and project membership on the server.
 * Admins have organization-wide access; partnership and ops users must be
 * explicit members of the target project.
 */
export function assertProjectAccess(
  user: AuthenticatedUser | null | undefined,
  projectId: string,
  allowedRoles: readonly Role[],
  memberships: readonly ProjectMembership[]
): AuthenticatedUser {
  assertHasRole(user, allowedRoles);
  if (user.role === "admin") {
    return user;
  }
  if (!isProjectMember(user.id, projectId, memberships)) {
    throw new AuthorizationError(
      "You do not have access to this project.",
      403
    );
  }
  return user;
}
