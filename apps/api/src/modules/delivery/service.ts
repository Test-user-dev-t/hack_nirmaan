import type { PageRequest } from "@/lib/pagination";
import { Prisma } from "@prisma/client";
import {
  FIELD_SETUP_ROLES,
  ROLES,
  idSchema,
  lineItemSchema,
  lineItemUpdateSchema,
  siteSchema,
  siteUpdateSchema,
  toDateOnly,
  type LineItemDto,
  type SiteRow,
} from "@nirman/shared";
import { ApiError } from "@/http/errors";
import { writeAudit, type AuditRequestMeta } from "@/lib/audit";
import { prisma } from "@/lib/db";
import { assertHasRole, assertProjectAccess, type AuthenticatedUser } from "@/lib/permissions";
import { ProjectInputError } from "@/modules/projects/errors";

/* Where and how the work happens. Operations, partnership and admin set up sites and activities;
   everyone on the project reads them. A site or activity is archived, never deleted, because
   updates and spending already point at it. */

const isDuplicate = (error: unknown) => error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002";

const toIso = (date: Date | null) => date?.toISOString() ?? null;

export async function countSites(user: AuthenticatedUser | null | undefined, projectId: string): Promise<number> {
  await assertProjectAccess(user, projectId, ROLES);
  return prisma.site.count({ where: { projectId: idSchema.parse(projectId) } });
}

export async function listSites(
  user: AuthenticatedUser | null | undefined,
  projectId: string,
  page?: PageRequest
): Promise<{ sites: SiteRow[] }> {
  await assertProjectAccess(user, projectId, ROLES);
  const id = idSchema.parse(projectId);
  const [sites, coordinators] = await Promise.all([
    prisma.site.findMany({
      where: { projectId: id },
      orderBy: [{ archivedAt: "asc" }, { name: "asc" }, { id: "asc" }],
      ...(page ? { skip: page.offset, take: page.limit } : {}),
    }),
    prisma.projectMember.findMany({
      where: { projectId: id, role: "FIELD", siteId: { not: null }, user: { disabledAt: null } },
      select: { siteId: true, user: { select: { id: true, name: true } } },
    }),
  ]);
  return {
    sites: sites.map((site) => ({
      id: site.id,
      projectId: site.projectId,
      name: site.name,
      district: site.district,
      state: site.state,
      archivedAt: toIso(site.archivedAt),
      coordinators: coordinators
        .filter((c) => c.siteId === site.id)
        .map((c) => ({ userId: c.user.id, name: c.user.name })),
    })),
  };
}

export async function createSite(
  user: AuthenticatedUser | null | undefined,
  projectId: string,
  input: unknown,
  meta: AuditRequestMeta = {}
): Promise<{ id: string }> {
  const actor = await assertProjectAccess(user, projectId, FIELD_SETUP_ROLES);
  const id = idSchema.parse(projectId);
  const data = siteSchema.parse(input);
  try {
    return await prisma.$transaction(async (tx) => {
      const site = await tx.site.create({ data: { ...data, projectId: id } });
      await writeAudit(tx, { actorId: actor.id, entityType: "site", entityId: site.id, action: "create", after: { projectId: id, ...data }, ...meta });
      return { id: site.id };
    });
  } catch (error) {
    if (isDuplicate(error)) throw new ProjectInputError("This project already has a site with this name.", "name");
    throw error;
  }
}

async function ownSite(tx: Prisma.TransactionClient, projectId: string, siteId: string) {
  const site = await tx.site.findFirst({ where: { id: siteId, projectId } });
  if (!site) throw new ApiError(404, "not_found", "Site not found.");
  return site;
}

export async function updateSite(
  user: AuthenticatedUser | null | undefined,
  projectId: string,
  siteId: string,
  input: unknown,
  meta: AuditRequestMeta = {}
): Promise<{ id: string }> {
  const actor = await assertProjectAccess(user, projectId, FIELD_SETUP_ROLES);
  const pid = idSchema.parse(projectId);
  const sid = idSchema.parse(siteId);
  const data = siteUpdateSchema.parse(input);
  try {
    return await prisma.$transaction(async (tx) => {
      const before = await ownSite(tx, pid, sid);
      await tx.site.update({ where: { id: sid }, data });
      await writeAudit(tx, {
        actorId: actor.id,
        entityType: "site",
        entityId: sid,
        action: "change",
        before: { name: before.name, district: before.district, state: before.state },
        after: { ...data },
        ...meta,
      });
      return { id: sid };
    });
  } catch (error) {
    if (isDuplicate(error)) throw new ProjectInputError("This project already has a site with this name.", "name");
    throw error;
  }
}

export async function setSiteArchived(
  user: AuthenticatedUser | null | undefined,
  projectId: string,
  siteId: string,
  archived: boolean,
  meta: AuditRequestMeta = {}
): Promise<{ id: string; archivedAt: string | null }> {
  const actor = await assertProjectAccess(user, projectId, FIELD_SETUP_ROLES);
  const pid = idSchema.parse(projectId);
  const sid = idSchema.parse(siteId);
  return prisma.$transaction(async (tx) => {
    const site = await ownSite(tx, pid, sid);
    if (Boolean(site.archivedAt) === archived) {
      throw new ApiError(409, "conflict", archived ? "This site is already archived." : "This site is already active.");
    }
    if (archived) {
      const assigned = await tx.projectMember.count({ where: { siteId: sid, user: { disabledAt: null } } });
      if (assigned) throw new ApiError(409, "conflict", "Move or remove the field coordinators at this site first.");
    }
    const archivedAt = archived ? new Date() : null;
    await tx.site.update({ where: { id: sid }, data: { archivedAt } });
    await writeAudit(tx, { actorId: actor.id, entityType: "site", entityId: sid, action: archived ? "archive" : "restore", after: { name: site.name }, ...meta });
    return { id: sid, archivedAt: toIso(archivedAt) };
  });
}

const activitySelect = {
  owner: { select: { name: true } },
  site: { select: { name: true } },
} satisfies Prisma.ActivityInclude;

type ActivityWithNames = Prisma.ActivityGetPayload<{ include: typeof activitySelect }>;

function toActivityRow(row: ActivityWithNames): LineItemDto {
  return {
    id: row.id,
    milestoneId: row.milestoneId,
    title: row.title,
    ownerId: row.ownerId,
    ownerName: row.owner?.name ?? null,
    siteId: row.siteId,
    siteName: row.site?.name ?? null,
    startDate: row.startDate ? toDateOnly(row.startDate) : null,
    budgetAmount: row.budgetAmount?.toFixed(2) ?? null,
    dueDate: row.dueDate ? toDateOnly(row.dueDate) : null,
    expectedEvidence: row.expectedEvidence,
    archivedAt: toIso(row.archivedAt),
  };
}

export async function listActivities(
  user: AuthenticatedUser | null | undefined,
  projectId: string
): Promise<{ activities: LineItemDto[] }> {
  await assertProjectAccess(user, projectId, ROLES);
  const rows = await prisma.activity.findMany({
    where: { milestone: { projectId: idSchema.parse(projectId) } },
    orderBy: [{ milestone: { targetDate: "asc" } }, { sortOrder: "asc" }, { id: "asc" }],
    include: activitySelect,
  });
  return { activities: rows.map(toActivityRow) };
}

function assertLineItemFieldAccess(user: AuthenticatedUser, input: unknown): void {
  if (input !== null && typeof input === "object" && ("startDate" in input || "budgetAmount" in input)) {
    assertHasRole(user, ["ops"]);
  }
}

/** An owner must be an active staff member of the project; a site must belong to it and be open. */
async function assertActivityLinks(
  tx: Prisma.TransactionClient,
  projectId: string,
  links: { ownerId?: string | null | undefined; siteId?: string | null | undefined }
): Promise<void> {
  if (links.siteId) {
    const site = await tx.site.findFirst({ where: { id: links.siteId, projectId, archivedAt: null }, select: { id: true } });
    if (!site) throw new ProjectInputError("Choose an open site of this project.", "siteId");
  }
  if (links.ownerId) {
    const owner = await tx.projectMember.findFirst({
      where: { projectId, userId: links.ownerId, siteId: null, user: { disabledAt: null } },
      select: { id: true },
    });
    if (!owner) throw new ProjectInputError("The owner must be an active member of this project.", "ownerId");
  }
}

export async function createActivity(
  user: AuthenticatedUser | null | undefined,
  projectId: string,
  milestoneId: string,
  input: unknown,
  meta: AuditRequestMeta = {}
): Promise<{ id: string }> {
  const actor = await assertProjectAccess(user, projectId, FIELD_SETUP_ROLES);
  assertLineItemFieldAccess(actor, input);
  const pid = idSchema.parse(projectId);
  const mid = idSchema.parse(milestoneId);
  const data = lineItemSchema.parse(input);
  return prisma.$transaction(async (tx) => {
    const milestone = await tx.milestone.findFirst({ where: { id: mid, projectId: pid }, select: { id: true } });
    if (!milestone) throw new ApiError(404, "not_found", "Milestone not found.");
    await assertActivityLinks(tx, pid, data);
    const sortOrder = (await tx.activity.count({ where: { milestoneId: mid } })) + 1;
    const row = await tx.activity.create({ data: { ...data, milestoneId: mid, sortOrder } });
    await writeAudit(tx, {
      actorId: actor.id,
      entityType: "activity",
      entityId: row.id,
      action: "create",
      after: {
        projectId: pid, milestoneId: mid, title: row.title, ownerId: row.ownerId, siteId: row.siteId,
        startDate: row.startDate && toDateOnly(row.startDate),
        dueDate: row.dueDate && toDateOnly(row.dueDate),
        budgetAmount: row.budgetAmount?.toFixed(2) ?? null,
        expectedEvidence: row.expectedEvidence,
      },
      ...meta,
    });
    return { id: row.id };
  });
}

/** Serialize plan edits, archival and donor-approved adjustments to the same line item. */
export async function lockProjectActivity(tx: Prisma.TransactionClient, projectId: string, activityId: string) {
  const locked = await tx.$queryRaw<{ id: string }[]>`
    SELECT a.id FROM "activity" a JOIN "milestone" m ON m.id = a."milestoneId"
    WHERE a.id = ${activityId} AND m."projectId" = ${projectId} FOR UPDATE OF a
  `;
  if (!locked.length) throw new ApiError(404, "not_found", "Activity not found.");
  return tx.activity.findUniqueOrThrow({ where: { id: activityId } });
}

export async function updateActivity(
  user: AuthenticatedUser | null | undefined,
  projectId: string,
  activityId: string,
  input: unknown,
  meta: AuditRequestMeta = {}
): Promise<{ id: string }> {
  const actor = await assertProjectAccess(user, projectId, FIELD_SETUP_ROLES);
  assertLineItemFieldAccess(actor, input);
  const pid = idSchema.parse(projectId);
  const aid = idSchema.parse(activityId);
  const data = lineItemUpdateSchema.parse(input);
  return prisma.$transaction(async (tx) => {
    const before = await lockProjectActivity(tx, pid, aid);
    const startDate = data.startDate === undefined ? before.startDate : data.startDate;
    const dueDate = data.dueDate === undefined ? before.dueDate : data.dueDate;
    if (startDate && dueDate && dueDate < startDate) {
      throw new ProjectInputError("Due date must be on or after the start date.", "dueDate");
    }
    await assertActivityLinks(tx, pid, data);
    await tx.activity.update({ where: { id: aid }, data });
    await writeAudit(tx, {
      actorId: actor.id,
      entityType: "activity",
      entityId: aid,
      action: "change",
      before: {
        title: before.title, ownerId: before.ownerId, siteId: before.siteId,
        startDate: before.startDate && toDateOnly(before.startDate),
        dueDate: before.dueDate && toDateOnly(before.dueDate),
        budgetAmount: before.budgetAmount?.toFixed(2) ?? null,
        expectedEvidence: before.expectedEvidence,
      },
      after: JSON.parse(JSON.stringify(data)) as Prisma.InputJsonObject,
      ...meta,
    });
    return { id: aid };
  });
}

export async function setActivityArchived(
  user: AuthenticatedUser | null | undefined,
  projectId: string,
  activityId: string,
  archived: boolean,
  meta: AuditRequestMeta = {}
): Promise<{ id: string; archivedAt: string | null }> {
  const actor = await assertProjectAccess(user, projectId, FIELD_SETUP_ROLES);
  const pid = idSchema.parse(projectId);
  const aid = idSchema.parse(activityId);
  return prisma.$transaction(async (tx) => {
    const row = await lockProjectActivity(tx, pid, aid);
    if (Boolean(row.archivedAt) === archived) {
      throw new ApiError(409, "conflict", archived ? "This activity is already archived." : "This activity is already active.");
    }
    const archivedAt = archived ? new Date() : null;
    await tx.activity.update({ where: { id: aid }, data: { archivedAt } });
    await writeAudit(tx, { actorId: actor.id, entityType: "activity", entityId: aid, action: archived ? "archive" : "restore", after: { title: row.title }, ...meta });
    return { id: aid, archivedAt: toIso(archivedAt) };
  });
}
