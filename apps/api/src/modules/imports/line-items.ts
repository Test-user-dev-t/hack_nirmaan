import { createHash, randomUUID } from "node:crypto";
import { Prisma } from "@prisma/client";
import type { z } from "zod";
import { toDateOnly } from "@nirman/shared";
import { ApiError } from "@/http/errors";
import { writeAudit, type AuditRequestMeta } from "@/lib/audit";
import { prisma } from "@/lib/db";
import type { AuthenticatedUser } from "@/lib/permissions";
import { today } from "@/modules/projects/today";
import { linkedLineItem, lineItemErrors, lineItemImportSchema, readLineItemFile } from "./line-item-file";

type FileRows = Awaited<ReturnType<typeof readLineItemFile>>;
type ValidRow = { row: number; data: z.output<typeof linkedLineItem> };
type PreviewRow = ValidRow | { row: number; errors: Record<string, string> };

async function validateRows(db: Prisma.TransactionClient, projectId: string, rows: FileRows): Promise<PreviewRow[]> {
  const [members, milestones] = await Promise.all([
    db.projectMember.findMany({
      where: {
        projectId, siteId: null, role: { not: "VIEWER" },
        user: { disabledAt: null, role: { in: ["admin", "partnership", "ops"] } },
      },
      select: { user: { select: { id: true, email: true } } },
    }),
    db.milestone.findMany({ where: { projectId }, select: { id: true, title: true } }),
  ]);
  const owners = new Map(members.map(({ user }) => [user.email.toLowerCase(), user.id]));
  return rows.map(({ row, parsed }) => {
    if (!parsed.success) return { row, errors: lineItemErrors(parsed.error) };
    const { milestone, ownerEmail, ...data } = parsed.data;
    const exact = milestones.find((entry) => entry.id === milestone);
    const byTitle = milestones.filter((entry) => entry.title.toLowerCase() === milestone.toLowerCase());
    const milestoneId = exact?.id ?? (byTitle.length === 1 ? byTitle[0]?.id : undefined);
    const ownerId = owners.get(ownerEmail);
    const errors: Record<string, string> = {};
    if (!ownerId) errors.ownerEmail = "Choose an active staff member of this project.";
    if (!milestoneId) errors.milestone = byTitle.length > 1
      ? "Several milestones share this title. Use the milestone ID."
      : "Choose a milestone of this project.";
    const linked = linkedLineItem.safeParse({ ...data, ownerId, milestoneId });
    if (!linked.success) {
      const issues = lineItemErrors(linked.error);
      delete issues.milestoneId;
      Object.assign(errors, issues);
    }
    if (Object.keys(errors).length || !linked.success) return { row, errors };
    return { row, data: linked.data };
  });
}

function parseImport(input: unknown) {
  const current = today();
  const { format, fileBase64, asOf = current } = lineItemImportSchema.parse(input);
  if (asOf > current) throw new ApiError(400, "invalid_input", "The status date cannot be in the future.");
  return { format, asOf, file: Buffer.from(fileBase64, "base64") };
}

export async function previewLineItems(projectId: string, input: unknown) {
  const { format, file } = parseImport(input);
  const rows = await validateRows(prisma, projectId, await readLineItemFile(format, file));
  return {
    valid: rows.every((row) => "data" in row),
    rows: rows.map((row) => "data" in row ? {
      row: row.row,
      data: {
        ...row.data, startDate: row.data.startDate ? toDateOnly(row.data.startDate) : null,
        dueDate: row.data.dueDate ? toDateOnly(row.data.dueDate) : null,
      },
    } : row),
  };
}

async function saveRows(tx: Prisma.TransactionClient, rows: ValidRow[], submissionId: string, projectId: string,
  actorId: string, meta: AuditRequestMeta) {
  const milestoneIds = [...new Set(rows.map(({ data }) => data.milestoneId))];
  // Continue ordering after the highest existing item, including archived items.
  const orders = await tx.activity.groupBy({
    by: ["milestoneId"],
    where: { milestoneId: { in: milestoneIds } },
    _max: { sortOrder: true },
  });
  const orderByMilestone = new Map(orders.map((row) => [row.milestoneId, row._max.sortOrder ?? 0]));
  const planned = rows.map(({ row, data: { budgetAmount, status, ...data } }) => {
    const id = randomUUID();
    const sortOrder = (orderByMilestone.get(data.milestoneId) ?? 0) + 1;
    orderByMilestone.set(data.milestoneId, sortOrder);
    return { row, id, status, sortOrder, data, budgetAmount };
  });
  await tx.activity.createMany({ data: planned.map(({ id, sortOrder, budgetAmount, data }) => ({
    ...data, id, sortOrder, budgetAmount: budgetAmount ? new Prisma.Decimal(budgetAmount) : null,
  })) });
  await tx.submissionActivityStatus.createMany({ data: planned.map(({ id, status }) => ({
    submissionId, activityId: id, state: status,
  })) });
  await tx.auditLog.createMany({ data: planned.map(({ row, id, status, budgetAmount, data }) => ({
    ...meta, actorId, entityType: "activity", entityId: id, action: "create",
    afterJson: {
      projectId, submissionId, row, status, budgetAmount, title: data.title, milestoneId: data.milestoneId,
      ownerId: data.ownerId, startDate: data.startDate ? toDateOnly(data.startDate) : null,
      dueDate: data.dueDate ? toDateOnly(data.dueDate) : null,
    },
  })) });
  return planned.map(({ id }) => id);
}

export async function importLineItems(actor: AuthenticatedUser, projectId: string, input: unknown, meta: AuditRequestMeta) {
  const { format, file, asOf } = parseImport(input);
  const rows = await readLineItemFile(format, file);
  const clientId = `line-item-import:${createHash("sha256").update(projectId).update(format).update(toDateOnly(asOf)).update(file).digest("hex")}`;
  return prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT id FROM "project" WHERE id = ${projectId} FOR UPDATE`;
    const existing = await tx.submission.findFirst({
      where: { projectId, clientId }, select: { id: true, activityStates: { select: { activityId: true } } },
    });
    if (existing) return { created: false, submissionId: existing.id, activityIds: existing.activityStates.map((item) => item.activityId) };
    const preview = await validateRows(tx, projectId, rows);
    const invalid = preview.flatMap((row) => "errors" in row ? Object.entries(row.errors).map(
      ([field, message]) => [`rows.${row.row}.${field}`, message]
    ) : []);
    if (invalid.length) {
      throw new ApiError(400, "validation_failed", "Fix the import errors and preview the file again.", Object.fromEntries(invalid));
    }
    const valid = preview.filter((row): row is ValidRow => "data" in row);
    const submission = await tx.submission.create({
      data: { projectId, periodStart: asOf, periodEnd: asOf, submittedById: actor.id, clientId, notes: "Line item tracker import" },
    });
    const activityIds = await saveRows(tx, valid, submission.id, projectId, actor.id, meta);
    await writeAudit(tx, {
      actorId: actor.id, entityType: "submission", entityId: submission.id, action: "submit",
      after: { projectId, source: "line_item_import", statusDate: toDateOnly(asOf), activityIds },
      ...meta,
    });
    return { created: true, submissionId: submission.id, activityIds };
  });
}
