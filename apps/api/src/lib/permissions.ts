import type { Prisma } from "@prisma/client";
import { ORG_WIDE_ROLES, hasRole, type AuthenticatedUser, type Role } from "@nirman/shared";
import { prisma } from "./db";

export { hasRole, type AuthenticatedUser };

/** Error thrown when an unauthenticated or unauthorized user attempts an action. */
export class AuthorizationError extends Error {
  public readonly statusCode: number;

  constructor(message: string, statusCode: 401 | 403 = 403) {
    super(message);
    this.name = "AuthorizationError";
    this.statusCode = statusCode;
  }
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
 * Query Postgres `project_member` to verify whether a user belongs to a project. A VIEWER row
 * (a retired project role that can no longer be assigned) grants nothing, so it can never carry
 * write access.
 */
export async function isProjectMember(
  userId: string,
  projectId: string
): Promise<boolean> {
  const membership = await prisma.projectMember.findFirst({
    where: { projectId, userId, role: { not: "VIEWER" } },
    select: { id: true },
  });
  return membership !== null;
}

/**
 * Staff reach a project in one of two ways: admin across every project, and everyone else as a
 * project member.
 */
async function staffReachesProject(user: AuthenticatedUser, projectId: string): Promise<boolean> {
  if (ORG_WIDE_ROLES.includes(user.role)) return true;
  return isProjectMember(user.id, projectId);
}

/** The same rule as a database filter, for lists of projects. */
export function staffProjectFilter(user: AuthenticatedUser): Prisma.ProjectWhereInput {
  if (ORG_WIDE_ROLES.includes(user.role)) return {};
  return { members: { some: { userId: user.id, role: { not: "VIEWER" } } } };
}

/**
 * Enforce both role permission and project reach on the server.
 * Admin reaches every project;
 * partnership and ops users must be explicit members of the target project in `project_member`.
 */
export async function assertProjectAccess(
  user: AuthenticatedUser | null | undefined,
  projectId: string,
  allowedRoles: readonly Role[]
): Promise<AuthenticatedUser> {
  assertHasRole(user, allowedRoles);
  if (!(await staffReachesProject(user, projectId))) {
    throw new AuthorizationError(
      "You do not have access to this project.",
      403
    );
  }
  return user;
}

/** Check a project named in input before Zod validates the rest of the request. */
export async function assertProjectInputAccess(
  user: AuthenticatedUser,
  projectId: unknown,
  allowedRoles: readonly Role[]
): Promise<void> {
  assertHasRole(user, allowedRoles);
  if (typeof projectId !== "string" || !projectId.trim()) return;
  const id = projectId.trim();
  if (user.role === "field") await assertFieldScope(user, id);
  else await assertProjectAccess(user, id, allowedRoles);
}

// ---------------------------------------------------------------------------------------------
// Field coordinators and donors. Everything about who may reach what lives below; routes and
// services call these functions and never build their own access queries.

/** What the caller may do on one project. */
export interface ProjectAccess {
  role: Role;
  /** null = the whole project. Set only for a field coordinator, and then never null. */
  siteId: string | null;
  isDonor: boolean;
}

const forbidden = (message = "You do not have access to this.") => new AuthorizationError(message, 403);

function requireUser(user: AuthenticatedUser | null | undefined): AuthenticatedUser {
  if (!user) throw new AuthorizationError("Authentication required.", 401);
  return user;
}

/**
 * A donor's projects, derived (they are never project members):
 * partner_contact (not revoked) -> partner -> donor_grant -> project_funding -> project.
 * This is the only place that join is written.
 */
export async function donorAccess(userId: string) {
  const contacts = await prisma.partnerContact.findMany({
    where: { userId, revokedAt: null },
    orderBy: { createdAt: "asc" },
    select: {
      partnerId: true,
      canSeeFinancials: true,
      partner: {
        select: { name: true, grants: { select: { id: true, funding: { select: { projectId: true } } } } },
      },
    },
  });
  /** projectId -> may this donor see money figures for it (true if any funding contact may). */
  const projects = new Map<string, boolean>();
  for (const contact of contacts) {
    for (const grant of contact.partner.grants) {
      for (const { projectId } of grant.funding) {
        projects.set(projectId, (projects.get(projectId) ?? false) || contact.canSeeFinancials);
      }
    }
  }
  return {
    partners: contacts.map((c) => ({ id: c.partnerId, name: c.partner.name, canSeeFinancials: c.canSeeFinancials })),
    grantIds: contacts.flatMap((c) => c.partner.grants.map((g) => g.id)),
    projects,
  };
}

export type DonorAccess = Awaited<ReturnType<typeof donorAccess>>;

/** The ids of every project a donor may read. */
export async function donorProjectIds(userId: string): Promise<string[]> {
  return [...(await donorAccess(userId)).projects.keys()];
}

/** Only donors get through; returns their resolved access. */
export async function assertDonor(user: AuthenticatedUser | null | undefined): Promise<{ user: AuthenticatedUser; access: DonorAccess }> {
  const caller = requireUser(user);
  if (caller.role !== "donor") throw forbidden("This page is for funder contacts.");
  const access = await donorAccess(caller.id);
  if (access.partners.length === 0) throw forbidden("Your funder access has been withdrawn.");
  return { user: caller, access };
}

/** A donor reading one project: 403 (never 404) when their partner does not fund it. */
export async function assertDonorProject(
  user: AuthenticatedUser | null | undefined,
  projectId: string
): Promise<{ user: AuthenticatedUser; access: DonorAccess; canSeeFinancials: boolean }> {
  const { user: caller, access } = await assertDonor(user);
  const canSeeFinancials = access.projects.get(projectId);
  if (canSeeFinancials === undefined) throw forbidden();
  return { user: caller, access, canSeeFinancials };
}

/** A field coordinator's one project and site. */
export interface FieldScope {
  user: AuthenticatedUser;
  projectId: string;
  siteId: string;
}

/**
 * Only field coordinators get through, scoped by their FIELD membership. A coordinator with rows
 * in several projects gets the one named, or their earliest one.
 */
export async function assertFieldScope(
  user: AuthenticatedUser | null | undefined,
  projectId?: string
): Promise<FieldScope> {
  const caller = requireUser(user);
  if (caller.role !== "field") throw forbidden("This page is for field coordinators.");
  const row = await prisma.projectMember.findFirst({
    where: { userId: caller.id, role: "FIELD", siteId: { not: null }, ...(projectId ? { projectId } : {}) },
    orderBy: { createdAt: "asc" },
    select: { projectId: true, siteId: true, site: { select: { projectId: true } } },
  });
  // The site must belong to the same project; a row that says otherwise grants nothing.
  if (!row?.siteId || row.site?.projectId !== row.projectId) {
    throw forbidden("You are not assigned to a site yet. Ask your operations manager.");
  }
  return { user: caller, projectId: row.projectId, siteId: row.siteId };
}

/** A field coordinator may act only on their own site. */
export function assertSameSite(scope: FieldScope, siteId: string): void {
  if (siteId !== scope.siteId) throw forbidden("You can only report for your own site.");
}

/**
 * The caller's effective access to one project: role, site scope, and whether they read as a donor.
 * Throws 403 when there is none. Admins have every project; staff need a project-wide membership;
 * field coordinators get their one site; donors get the projects their partner funds.
 */
export async function resolveProjectAccess(
  user: AuthenticatedUser | null | undefined,
  projectId: string
): Promise<ProjectAccess> {
  const caller = requireUser(user);
  if (caller.role === "donor") {
    await assertDonorProject(caller, projectId);
    return { role: caller.role, siteId: null, isDonor: true };
  }
  if (caller.role === "field") {
    const scope = await assertFieldScope(caller, projectId);
    return { role: caller.role, siteId: scope.siteId, isDonor: false };
  }
  if (ORG_WIDE_ROLES.includes(caller.role)) {
    return { role: caller.role, siteId: null, isDonor: false };
  }
  const row = await prisma.projectMember.findFirst({
    where: { projectId, userId: caller.id, siteId: null, role: { not: "VIEWER" } },
    select: { id: true },
  });
  if (!row) throw forbidden("You do not have access to this project.");
  return { role: caller.role, siteId: null, isDonor: false };
}

const READ_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

/** Request paths each outside role may reach. Everything else is staff-only. */
const NOTIFICATION_PATH = /^\/api\/notifications(\/|$)/;
const FIELD_PATHS = [/^\/api\/me$/, /^\/api\/field(\/|$)/, /^\/api\/storage\/upload-url$/, NOTIFICATION_PATH];
const DONOR_PATHS = [/^\/api\/me$/, /^\/api\/donor(\/|$)/, NOTIFICATION_PATH];
const FIELD_TASK_READ = /^\/api\/tasks\/?$/;
const FIELD_TASK_WRITE = /^\/api\/tasks\/[^/]+\/status\/?$/;
/** The only writes a donor may make: confirm a report was read, and ask a question about it. */
const DONOR_WRITES = [
  /^\/api\/donor\/reports\/[^/]+\/(acknowledge|messages)$/,
  // Their own inbox: mark read, choose how to be told, register a device.
  /^\/api\/notifications\/(read-all|preferences|push\/subscribe|push\/unsubscribe|[^/]+\/read)$/,
];
const OUTSIDE_ONLY = [/^\/api\/field(\/|$)/, /^\/api\/donor(\/|$)/];

/**
 * The route boundary, checked once for every /api request before routing (Better Auth's own
 * /api/auth routes, such as sign-out, are mounted ahead of it). A donor can never write, and the
 * two outside roles can only reach their own surface, so a check missed further down cannot leak
 * data or become a write.
 */
export function routeRefusal(role: Role, method: string, path: string): string | null {
  if (role === "donor" && !READ_METHODS.has(method.toUpperCase()) && !(["POST", "PUT"].includes(method.toUpperCase()) && DONOR_WRITES.some((p) => p.test(path)))) {
    return "Funder access is read-only, apart from confirming a report, asking about it, and managing their own notifications.";
  }
  if (role === "donor") return DONOR_PATHS.some((p) => p.test(path)) ? null : "This is not part of the funder portal.";
  if (role === "field") {
    const taskRead = READ_METHODS.has(method.toUpperCase()) && FIELD_TASK_READ.test(path);
    const taskWrite = method.toUpperCase() === "POST" && FIELD_TASK_WRITE.test(path);
    return taskRead || taskWrite || FIELD_PATHS.some((p) => p.test(path)) ? null : "This is not part of the field app.";
  }
  return OUTSIDE_ONLY.some((p) => p.test(path)) ? "This page is for field coordinators and funders." : null;
}
