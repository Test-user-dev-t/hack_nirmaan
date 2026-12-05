import { prisma } from "./db";
import type { Role } from "./validation";

export interface AuthenticatedUser {
  id: string;
  email: string;
  name: string;
  role: Role;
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

/** Query Postgres `project_member` to verify whether a user belongs to a project. */
export async function isProjectMember(
  userId: string,
  projectId: string
): Promise<boolean> {
  const membership = await prisma.projectMember.findUnique({
    where: {
      projectId_userId: {
        projectId,
        userId,
      },
    },
    select: { id: true },
  });
  return membership !== null;
}

/**
 * Enforce both role permission and project membership on the server.
 * Admins have organization-wide access; partnership and ops users must be
 * explicit members of the target project in `project_member`.
 */
export async function assertProjectAccess(
  user: AuthenticatedUser | null | undefined,
  projectId: string,
  allowedRoles: readonly Role[]
): Promise<AuthenticatedUser> {
  assertHasRole(user, allowedRoles);
  if (user.role === "admin") {
    return user;
  }
  const member = await isProjectMember(user.id, projectId);
  if (!member) {
    throw new AuthorizationError(
      "You do not have access to this project.",
      403
    );
  }
  return user;
}
