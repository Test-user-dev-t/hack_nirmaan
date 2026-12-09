import { randomUUID } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import { Prisma } from "@prisma/client";
import { toDateOnly, type AuthenticatedUser, type WorkbookCommit, type WorkbookPreview } from "@nirman/shared";
import { ApiError } from "@/http/errors";
import { writeAudit, type AuditEntityType, type AuditRequestMeta } from "@/lib/audit";
import { prisma } from "@/lib/db";
import { inspectTrackerWorkbook, workbookKey, type PlannedLineItem, type PlannedProject } from "./tracker-preview";
import { readTrackerWorkbook, workbookNameKey } from "./tracker-workbook";

interface ImportContext {
  tx: Prisma.TransactionClient;
  actorId: string;
  meta: AuditRequestMeta;
}

interface SavedProject {
  id: string;
  siteId: string | null;
  endDate: Date;
  milestoneId?: string;
}

async function audit(
  { tx, actorId, meta }: ImportContext, type: AuditEntityType, entityId: string,
  after: Prisma.InputJsonObject, before?: Prisma.InputJsonObject,
) {
  await writeAudit(tx, { actorId, ...meta, entityType: type, entityId, action: before ? "change" : "import_create", before, after });
}

async function saveProject(
  context: ImportContext, plan: PlannedProject, partnerIds: Map<string, string>, result: WorkbookCommit,
): Promise<SavedProject> {
  const { tx, actorId } = context;
  const { row, existing, key } = plan;
  if (!row.startDate || !row.endDate || !row.status) {
    throw new ApiError(400, "invalid_input", "Check the project dates and status in the preview.");
  }
  const dates = { startDate: new Date(row.startDate), endDate: new Date(row.endDate) };
  const data = {
    workbookKey: key, name: row.project, vertical: row.vertical, mouDuration: row.mouDuration,
    ...dates, status: row.status, workbookDetails: row.details,
  };
  const after = { ...data, startDate: row.startDate, endDate: row.endDate };
  let id: string;
  let changed = false;
  if (existing) {
    id = existing.id;
    const before = {
      workbookKey: existing.workbookKey, name: existing.name, vertical: existing.vertical,
      mouDuration: existing.mouDuration, status: existing.status, workbookDetails: existing.workbookDetails,
      startDate: toDateOnly(existing.startDate), endDate: toDateOnly(existing.endDate),
    };
    if (!isDeepStrictEqual(before, after)) {
      await tx.project.update({ where: { id }, data });
      await audit(context, "project", id, after, before);
      changed = true;
    }
  } else {
    const project = await tx.project.create({
      data: {
        ...data, code: `WB-${key.slice(0, 20).toUpperCase()}`, createdById: actorId,
      },
    });
    id = project.id;
    await audit(context, "project", id, { ...after, code: project.code });

    const donorKey = workbookNameKey(row.donor);
    let partnerId = plan.partner?.id ?? partnerIds.get(donorKey);
    if (!partnerId) {
      const partner = await tx.partner.create({ data: { name: row.donor } });
      partnerId = partner.id;
      partnerIds.set(donorKey, partnerId);
      result.donorsCreated += 1;
      await audit(context, "partner", partnerId, { name: partner.name, kind: partner.kind });
    }
    const grant = await tx.donorGrant.create({
      data: {
        title: "Tracker import (amount not supplied)", partnerId, ...dates,
        totalAmount: new Prisma.Decimal("0.00"), currency: "INR",
      },
    });
    await audit(context, "donor_grant", grant.id, {
      partnerId, title: grant.title, totalAmount: grant.totalAmount.toFixed(2), currency: grant.currency,
      startDate: row.startDate, endDate: row.endDate,
    });
    await tx.projectFunding.create({ data: { projectId: id, grantId: grant.id, amount: new Prisma.Decimal("0.00") } });
    await audit(context, "project_funding", `${id}:${grant.id}`, { projectId: id, grantId: grant.id, amount: "0.00" });

    const projectMembers = new Map<string, "PARTNERSHIP_MANAGER" | "OPS_MANAGER">([[actorId, "PARTNERSHIP_MANAGER"]]);
    for (const member of plan.members) {
      projectMembers.set(member.id, member.role === "ops" ? "OPS_MANAGER" : "PARTNERSHIP_MANAGER");
    }
    for (const [userId, role] of projectMembers) {
      const membership = { projectId: id, userId, role };
      const member = await tx.projectMember.create({ data: membership });
      await audit(context, "project_member", member.id, membership);
    }
    result.projectsCreated += 1;
  }

  const previous = existing?.sites.find(({ name }) => workbookNameKey(name) === workbookNameKey(row.site));
  let siteId = previous?.id ?? null;
  if (row.site) {
    const next = { name: row.site, district: row.district ?? previous?.district ?? null, state: row.state ?? previous?.state ?? null };
    if (!previous) {
      const site = await tx.site.create({ data: { ...next, projectId: id } });
      siteId = site.id;
      await audit(context, "site", site.id, { ...next, projectId: id });
      changed = true;
    } else {
      const before = { name: previous.name, district: previous.district, state: previous.state };
      if (!isDeepStrictEqual(before, next)) {
        await tx.site.update({ where: { id: previous.id }, data: next });
        await audit(context, "site", previous.id, { ...next, projectId: id }, { ...before, projectId: id });
        changed = true;
      }
    }
  }
  if (existing && changed) result.projectsUpdated += 1;
  return { id, siteId, endDate: dates.endDate };
}

const milestoneTitle = "Imported workbook line items";

async function importMilestone(context: ImportContext, project: SavedProject): Promise<string> {
  if (project.milestoneId) return project.milestoneId;
  const { tx } = context;
  const existing = await tx.milestone.findFirst({
    where: { projectId: project.id, title: milestoneTitle }, orderBy: { id: "asc" },
  });
  if (existing) {
    project.milestoneId = existing.id;
    return existing.id;
  }
  const milestone = await tx.milestone.create({
    data: { projectId: project.id, title: milestoneTitle, targetDate: project.endDate },
  });
  await audit(context, "milestone", milestone.id, {
    projectId: project.id, title: milestoneTitle, targetDate: toDateOnly(project.endDate),
  });
  project.milestoneId = milestone.id;
  return milestone.id;
}

async function saveLineItem(
  context: ImportContext, plan: PlannedLineItem, project: SavedProject, result: WorkbookCommit,
): Promise<string> {
  const { tx } = context;
  const { row, existing } = plan;
  const data = {
    workbookKey: workbookKey(project.id, workbookNameKey(row.title)),
    title: row.title,
    siteId: project.siteId,
    ownerId: plan.owner?.id ?? existing?.ownerId ?? null,
    startDate: row.startDate ? new Date(row.startDate) : null,
    dueDate: row.endDate ? new Date(row.endDate) : null,
    workbookDetails: { ...row.details, status: row.status },
  };
  const after = { ...data, startDate: row.startDate, dueDate: row.endDate, projectId: project.id };
  if (existing) {
    const before = {
      workbookKey: existing.workbookKey, title: existing.title, siteId: existing.siteId, ownerId: existing.ownerId,
      startDate: existing.startDate ? toDateOnly(existing.startDate) : null,
      dueDate: existing.dueDate ? toDateOnly(existing.dueDate) : null,
      workbookDetails: existing.workbookDetails, projectId: project.id,
    };
    if (!isDeepStrictEqual(before, after)) {
      await tx.activity.update({ where: { id: existing.id }, data });
      await audit(context, "activity", existing.id, after, before);
      result.lineItemsUpdated += 1;
    }
    return existing.id;
  }
  const milestoneId = await importMilestone(context, project);
  const activity = await tx.activity.create({ data: { ...data, milestoneId } });
  await audit(context, "activity", activity.id, { ...after, milestoneId });
  result.lineItemsCreated += 1;
  return activity.id;
}

interface WorkbookNote {
  id: string;
  projectId: string;
  activityId: string;
  occurredAt: Date;
  summary: string;
}

async function saveNotes({ tx, actorId, meta }: ImportContext, notes: WorkbookNote[]) {
  // RETURNING identifies just the new notes, so a re-import leaves their original author and audit history intact.
  const added = await tx.interaction.createManyAndReturn({
    data: notes.map((note) => ({ ...note, type: "NOTE", authorId: actorId })),
    skipDuplicates: true,
    select: { id: true, projectId: true, activityId: true, occurredAt: true, type: true },
  });
  await tx.auditLog.createMany({
    data: added.map(({ id, occurredAt, ...note }) => ({
      ...meta, actorId, entityType: "interaction", entityId: id, action: "create",
      afterJson: { ...note, occurredAt: occurredAt.toISOString() },
    })),
  });
  return added.length;
}

export async function previewTrackerWorkbook(actor: AuthenticatedUser, bytes: Buffer): Promise<WorkbookPreview> {
  return (await inspectTrackerWorkbook(prisma, actor, await readTrackerWorkbook(bytes))).preview;
}

export async function commitTrackerWorkbook(
  actor: AuthenticatedUser, fileName: string, bytes: Buffer, meta: AuditRequestMeta,
): Promise<WorkbookCommit> {
  const workbook = await readTrackerWorkbook(bytes);
  return prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('nirmaan:tracker-workbook-import'))`;
    const { projects, lineItems, preview } = await inspectTrackerWorkbook(tx, actor, workbook);
    if (preview.errorCount) {
      const invalid = [...preview.projects, ...preview.lineItems].filter(({ problems }) => problems.some(({ severity }) => severity === "error"));
      throw new ApiError(400, "invalid_input", "Fix the rows in the preview before importing.", {
        rows: invalid.slice(0, 10).map(({ sheet, row }) => `${sheet} row ${row}`).join(", "),
      });
    }

    // Hold membership rows until commit so an access change cannot race an update.
    const memberIds = projects.flatMap(({ existing }) => existing?.members.map(({ id }) => id) ?? []);
    if (memberIds.length) {
      const current = await tx.$queryRaw<{ id: string }[]>`
        SELECT id FROM project_member WHERE id IN (${Prisma.join(memberIds)})
        AND "userId" = ${actor.id} AND "siteId" IS NULL AND role <> 'VIEWER' FOR SHARE
      `;
      if (current.length !== new Set(memberIds).size) throw new ApiError(403, "forbidden", "Project access changed. Preview the workbook again.");
    }

    const result: WorkbookCommit = {
      importId: null, donorsCreated: 0, projectsCreated: 0, projectsUpdated: 0,
      lineItemsCreated: 0, lineItemsUpdated: 0, notesCreated: 0, unmatchedPeople: preview.unmatchedPeople,
    };
    const context = { tx, actorId: actor.id, meta };
    const partnerIds = new Map<string, string>();
    const saved = new Map<string, SavedProject>();
    for (const project of projects) {
      saved.set(project.key, await saveProject(context, project, partnerIds, result));
    }
    const notes: WorkbookNote[] = [];
    for (const line of lineItems) {
      const project = saved.get(line.project.key)!;
      const activityId = await saveLineItem(context, line, project, result);
      for (const { date, text } of line.row.monthUpdates) {
        notes.push({
          id: `workbook-${workbookKey(activityId, date, text)}`, projectId: project.id, activityId,
          occurredAt: new Date(date), summary: text,
        });
      }
    }
    for (let offset = 0; offset < notes.length; offset += 1000) {
      result.notesCreated += await saveNotes(context, notes.slice(offset, offset + 1000));
    }
    if (result.projectsCreated + result.projectsUpdated + result.lineItemsCreated + result.lineItemsUpdated + result.notesCreated > 0) {
      result.importId = randomUUID();
      await audit(context, "spreadsheet_import", result.importId, {
        fileName, projectsCreated: result.projectsCreated, projectsUpdated: result.projectsUpdated,
        lineItemsCreated: result.lineItemsCreated, lineItemsUpdated: result.lineItemsUpdated,
        donorsCreated: result.donorsCreated, notesCreated: result.notesCreated,
      });
    }
    return result;
  }, { maxWait: 10_000, timeout: 120_000 });
}
