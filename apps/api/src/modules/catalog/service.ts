import {
  MANAGER_ROLES,
  ROLES,
  expenseCategorySchema,
  idSchema,
  reportKindSchema,
  type ExpenseCategoryRow,
  type ReportKindRow,
} from "@nirman/shared";
import { ApiError } from "@/http/errors";
import { writeAudit, type AuditRequestMeta } from "@/lib/audit";
import { prisma } from "@/lib/db";
import { assertHasRole, type AuthenticatedUser } from "@/lib/permissions";
import { ProjectInputError } from "@/modules/projects/errors";

/* Two lists an organisation keeps for itself: what spending can be filed under, and which reports
   a funder can ask for. Staff read them; admin and partnership manage them. An entry is archived,
   never renamed or deleted, because past expenses and report dates keep what they were filed as. */

const toIso = (date: Date | null) => date?.toISOString() ?? null;

function manager(user: AuthenticatedUser | null | undefined): AuthenticatedUser {
  assertHasRole(user, MANAGER_ROLES);
  return user;
}

/** "Utilisation certificate" -> "UTILISATION_CERTIFICATE". */
export function reportKindKey(label: string): string {
  return label
    .normalize("NFKD")
    .replace(/[^\w\s-]/g, "")
    .trim()
    .replace(/[\s-]+/g, "_")
    .toUpperCase()
    .slice(0, 60);
}

/** Names open for new spending, in the organisation's order. Also used by the field coordinator's form. */
export async function activeExpenseCategoryNames(): Promise<string[]> {
  const rows = await prisma.expenseCategory.findMany({
    where: { archivedAt: null },
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    select: { name: true },
  });
  return rows.map((row) => row.name);
}

/** Refuse a category that is not open for new spending. */
export async function assertExpenseCategory(name: string, field = "category"): Promise<void> {
  const found = await prisma.expenseCategory.count({ where: { name, archivedAt: null } });
  if (!found) throw new ProjectInputError("Choose one of the available categories.", field);
}

export async function listExpenseCategories(
  user: AuthenticatedUser | null | undefined,
  includeArchived: boolean
): Promise<{ categories: ExpenseCategoryRow[] }> {
  assertHasRole(user, ROLES);
  const rows = await prisma.expenseCategory.findMany({
    where: includeArchived ? {} : { archivedAt: null },
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
  });
  return { categories: rows.map((r) => ({ id: r.id, name: r.name, archivedAt: toIso(r.archivedAt) })) };
}

export async function createExpenseCategory(
  user: AuthenticatedUser | null | undefined,
  input: unknown,
  meta: AuditRequestMeta = {}
): Promise<{ id: string }> {
  const actor = manager(user);
  const data = expenseCategorySchema.parse(input);
  const clash = await prisma.expenseCategory.findFirst({
    where: { name: { equals: data.name, mode: "insensitive" } },
    select: { archivedAt: true },
  });
  if (clash) {
    throw new ProjectInputError(
      clash.archivedAt ? "A category with this name exists but is archived. Restore it instead." : "A category with this name already exists.",
      "name"
    );
  }
  return prisma.$transaction(async (tx) => {
    const last = await tx.expenseCategory.aggregate({ _max: { sortOrder: true } });
    const row = await tx.expenseCategory.create({ data: { name: data.name, sortOrder: (last._max.sortOrder ?? 0) + 1 } });
    await writeAudit(tx, { actorId: actor.id, entityType: "expense_category", entityId: row.id, action: "create", after: { name: row.name }, ...meta });
    return { id: row.id };
  });
}

export async function setExpenseCategoryArchived(
  user: AuthenticatedUser | null | undefined,
  categoryId: string,
  archived: boolean,
  meta: AuditRequestMeta = {}
): Promise<{ id: string; archivedAt: string | null }> {
  const actor = manager(user);
  const id = idSchema.parse(categoryId);
  return prisma.$transaction(async (tx) => {
    const row = await tx.expenseCategory.findUnique({ where: { id } });
    if (!row) throw new ApiError(404, "not_found", "Category not found.");
    if (Boolean(row.archivedAt) === archived) {
      throw new ApiError(409, "conflict", archived ? "This category is already archived." : "This category is already active.");
    }
    if (archived) {
      const open = await tx.expenseCategory.count({ where: { archivedAt: null, id: { not: id } } });
      if (!open) throw new ApiError(409, "conflict", "Keep at least one category available.");
    }
    const archivedAt = archived ? new Date() : null;
    await tx.expenseCategory.update({ where: { id }, data: { archivedAt } });
    await writeAudit(tx, {
      actorId: actor.id,
      entityType: "expense_category",
      entityId: id,
      action: archived ? "archive" : "restore",
      after: { name: row.name },
      ...meta,
    });
    return { id, archivedAt: toIso(archivedAt) };
  });
}

export async function listReportKinds(
  user: AuthenticatedUser | null | undefined,
  includeArchived: boolean
): Promise<{ kinds: ReportKindRow[] }> {
  assertHasRole(user, ROLES);
  const rows = await prisma.reportKind.findMany({
    where: includeArchived ? {} : { archivedAt: null },
    orderBy: [{ sortOrder: "asc" }, { label: "asc" }],
  });
  return { kinds: rows.map((r) => ({ id: r.id, key: r.key, label: r.label, archivedAt: toIso(r.archivedAt) })) };
}

export async function createReportKind(
  user: AuthenticatedUser | null | undefined,
  input: unknown,
  meta: AuditRequestMeta = {}
): Promise<{ id: string; key: string }> {
  const actor = manager(user);
  const data = reportKindSchema.parse(input);
  const key = reportKindKey(data.label);
  if (!key) throw new ProjectInputError("Use letters or numbers in the name.", "label");
  const clash = await prisma.reportKind.findFirst({
    where: { OR: [{ key }, { label: { equals: data.label, mode: "insensitive" } }] },
    select: { archivedAt: true },
  });
  if (clash) {
    throw new ProjectInputError(
      clash.archivedAt ? "A report with this name exists but is archived. Restore it instead." : "A report with this name already exists.",
      "label"
    );
  }
  return prisma.$transaction(async (tx) => {
    const last = await tx.reportKind.aggregate({ _max: { sortOrder: true } });
    const row = await tx.reportKind.create({ data: { key, label: data.label, sortOrder: (last._max.sortOrder ?? 0) + 1 } });
    await writeAudit(tx, { actorId: actor.id, entityType: "report_kind", entityId: row.id, action: "create", after: { key, label: data.label }, ...meta });
    return { id: row.id, key };
  });
}

export async function setReportKindArchived(
  user: AuthenticatedUser | null | undefined,
  kindId: string,
  archived: boolean,
  meta: AuditRequestMeta = {}
): Promise<{ id: string; archivedAt: string | null }> {
  const actor = manager(user);
  const id = idSchema.parse(kindId);
  return prisma.$transaction(async (tx) => {
    const row = await tx.reportKind.findUnique({ where: { id } });
    if (!row) throw new ApiError(404, "not_found", "Report kind not found.");
    if (Boolean(row.archivedAt) === archived) {
      throw new ApiError(409, "conflict", archived ? "This report kind is already archived." : "This report kind is already active.");
    }
    if (archived) {
      const open = await tx.reportKind.count({ where: { archivedAt: null, id: { not: id } } });
      if (!open) throw new ApiError(409, "conflict", "Keep at least one report kind available.");
    }
    const archivedAt = archived ? new Date() : null;
    await tx.reportKind.update({ where: { id }, data: { archivedAt } });
    await writeAudit(tx, {
      actorId: actor.id,
      entityType: "report_kind",
      entityId: id,
      action: archived ? "archive" : "restore",
      after: { key: row.key, label: row.label },
      ...meta,
    });
    return { id, archivedAt: toIso(archivedAt) };
  });
}
