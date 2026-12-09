import { randomUUID } from "node:crypto";
import {
  ACTIVITY_STATES, saveLineItemSchema, toDateOnly, type ActivityState,
} from "@nirman/shared";
import type { Prisma } from "@prisma/client";
import { z } from "zod";
import { ApiError } from "@/http/errors";
import { writeAudit, type AuditRequestMeta } from "@/lib/audit";
import { prisma } from "@/lib/db";
import type { AuthenticatedUser } from "@/lib/permissions";
import { today } from "@/modules/projects/today";
import { readImportWorkbook, type ParsedWorkbook } from "./workbook";

const columns = {
  title: ["title", "line item", "line item title", "activity title"],
  ownerEmail: ["owner email", "activity owner email"],
  startDate: ["start", "start date"],
  dueDate: ["end", "end date", "due date"],
  budgetAmount: ["budget", "budget inr", "budget amount"],
  status: ["status"],
};

const rowSchema = z.strictObject({
  ownerEmail: z.email("Enter a valid owner email.").max(254),
  startDate: z.iso.date("Enter a start date as YYYY-MM-DD."),
  dueDate: z.iso.date("Enter an end date as YYYY-MM-DD."),
  status: z.enum(ACTIVITY_STATES, "Use Not started, In progress, Blocked, or Completed."),
});

const key = (value: string) => value.trim().toLowerCase();
const headerKey = (value: string) => key(value).replace(/[_-]+/g, " ").replace(/\s+/g, " ");

function columnIndexes(headers: string[]) {
  const normalized = headers.map(headerKey);
  return Object.fromEntries(Object.entries(columns).map(([name, aliases]) => {
    const indexes = normalized.flatMap((header, index) => aliases.includes(header) ? [index] : []);
    if (indexes.length !== 1) {
      throw new ApiError(400, "invalid_input", `Include one “${aliases[0]}” column.`);
    }
    return [name, indexes[0]];
  }));
}

async function inspectRows(
  db: Prisma.TransactionClient,
  projectId: string,
  milestoneId: string,
  workbook: ParsedWorkbook,
) {
  const indexes = columnIndexes(workbook.headers);
  const milestone = await db.milestone.findFirst({
    where: { id: milestoneId, projectId },
    select: { activities: { where: { archivedAt: null }, select: { title: true, sortOrder: true } } },
  });
  if (!milestone) throw new ApiError(404, "not_found", "Milestone not found in this project.");

  const members = await db.user.findMany({
    where: { disabledAt: null, projectMemberships: { some: { projectId, role: { not: "VIEWER" } } } },
    select: { id: true, email: true },
  });
  const owners = new Map(members.map((member) => [key(member.email), member.id]));
  const titles = new Set(milestone.activities.map((activity) => key(activity.title)));
  const rows = workbook.rows.map(({ rowNumber, cells }) => {
    const cell = (column: keyof typeof columns) => cells[indexes[column] ?? -1] ?? "";
    const values = {
      title: cell("title"),
      ownerEmail: key(cell("ownerEmail")),
      startDate: cell("startDate"),
      dueDate: cell("dueDate"),
      budgetAmount: cell("budgetAmount"),
      status: cell("status").toUpperCase().replace(/[ -]+/g, "_"),
    };
    const fields = rowSchema.safeParse({
      ownerEmail: values.ownerEmail, startDate: values.startDate, dueDate: values.dueDate, status: values.status,
    });
    const ownerId = owners.get(values.ownerEmail);
    const plan = saveLineItemSchema.safeParse({
      title: values.title, ownerId, startDate: values.startDate,
      dueDate: values.dueDate, budgetAmount: values.budgetAmount,
    });
    const errors = [...(plan.error?.issues ?? []), ...(fields.error?.issues ?? [])].map((issue) => issue.message);
    if (fields.success && !ownerId) errors.push("Owner must be an active member of this project.");
    const title = key(values.title);
    if (titles.has(title)) errors.push("A line item with this title already exists in the milestone or spreadsheet.");
    if (title) titles.add(title);
    return {
      preview: { rowNumber, values, errors },
      lineItem: !errors.length && plan.success && fields.success ? { plan: plan.data, status: fields.data.status } : null,
    };
  });
  const nextSortOrder = milestone.activities.reduce((highest, row) => Math.max(highest, row.sortOrder), -1) + 1;
  return { rows, nextSortOrder };
}

export async function previewLineItems(projectId: string, milestoneId: string, fileName: string, bytes: Buffer) {
  const workbook = await readImportWorkbook(fileName, bytes);
  const { rows } = await inspectRows(prisma, projectId, milestoneId, workbook);
  const validCount = rows.filter((row) => row.lineItem !== null).length;
  return { fileName, rowCount: rows.length, validCount, invalidCount: rows.length - validCount, rows: rows.map((row) => row.preview) };
}

export async function importLineItems(
  actor: AuthenticatedUser, projectId: string, milestoneId: string, fileName: string, bytes: Buffer, meta: AuditRequestMeta,
) {
  const workbook = await readImportWorkbook(fileName, bytes);
  return prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`line-item-import:${milestoneId}`}))`;
    const { rows, nextSortOrder } = await inspectRows(tx, projectId, milestoneId, workbook);
    const invalid = rows.filter((row) => row.lineItem === null);
    if (invalid.length) {
      throw new ApiError(400, "invalid_input", "Fix the rows in the preview before importing.", {
        rows: invalid.slice(0, 10).map(({ preview }) => preview.rowNumber).join(", "),
      });
    }
    const activityStates: { activityId: string; state: ActivityState }[] = [];
    for (const [index, { lineItem, preview }] of rows.entries()) {
      if (!lineItem) continue;
      const activity = await tx.activity.create({
        data: { ...lineItem.plan, milestoneId, sortOrder: nextSortOrder + index },
      });
      activityStates.push({ activityId: activity.id, state: lineItem.status });
      await writeAudit(tx, {
        actorId: actor.id, entityType: "activity", entityId: activity.id, action: "import_create", ...meta,
        after: { projectId, milestoneId, ...preview.values, ownerId: activity.ownerId, source: fileName },
      });
    }
    // Preserve spreadsheet status as ordinary progress awaiting partnership review.
    const date = today();
    const submission = await tx.submission.create({
      data: {
        projectId, submittedById: actor.id, periodStart: date, periodEnd: date,
        notes: `Status imported from ${fileName}`, activityStates: { create: activityStates },
      },
    });
    await writeAudit(tx, {
      actorId: actor.id, entityType: "submission", entityId: submission.id, action: "submit", ...meta,
      after: { projectId, periodStart: toDateOnly(date), periodEnd: toDateOnly(date), activities: activityStates, source: fileName },
    });
    const importId = randomUUID();
    await writeAudit(tx, {
      actorId: actor.id, entityType: "spreadsheet_import", entityId: importId, action: "import_project_plan", ...meta,
      after: { projectId, milestoneId, fileName, activitiesCreated: activityStates.length, submissionId: submission.id },
    });
    return { importId, activitiesCreated: activityStates.length, submissionId: submission.id };
  }, { timeout: 30_000 });
}
