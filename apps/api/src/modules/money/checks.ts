import {
  EXPENSE_CHECK_ROLES,
  expenseCheckSchema,
  idSchema,
  toDateOnly,
  type ExpenseQueueItem,
} from "@nirman/shared";
import { ApiError } from "@/http/errors";
import { expenseQueried } from "@/modules/notifications/events";
import { writeAudit, type AuditRequestMeta } from "@/lib/audit";
import { prisma } from "@/lib/db";
import {
  AuthorizationError,
  assertHasRole,
  assertProjectAccess,
  staffProjectFilter,
  withOrgWideRead,
  type AuthenticatedUser,
} from "@/lib/permissions";
import { ProjectInputError } from "@/modules/projects/errors";

export const EXPENSE_QUEUE_ROLES = withOrgWideRead(EXPENSE_CHECK_ROLES);
import { currentExpenses } from "./balances";
import { decodeExpense } from "./encoding";

/* A partnership manager checks recorded spending against its bill. A check is a new row; the newest one is the
   state. A queried expense is put right by a correction (a new expense), which is checked afresh. */

export async function createExpenseCheck(
  user: AuthenticatedUser | null | undefined,
  projectId: string,
  expenseId: string,
  input: unknown,
  meta: AuditRequestMeta = {}
): Promise<{ id: string }> {
  const actor = await assertProjectAccess(user, projectId, EXPENSE_CHECK_ROLES);
  const pid = idSchema.parse(projectId);
  const eid = idSchema.parse(expenseId);
  const data = expenseCheckSchema.parse(input);

  return prisma.$transaction(async (tx) => {
    const expense = await tx.expenseEntry.findFirst({
      where: { id: eid, projectId: pid },
      select: {
        recordedById: true,
        supersededBy: { select: { id: true } },
        checks: { orderBy: [{ checkedAt: "desc" }, { id: "desc" }], take: 1, select: { decision: true } },
      },
    });
    if (!expense) throw new ApiError(404, "not_found", "Expense not found.");
    if (expense.recordedById === actor.id) {
      throw new AuthorizationError("Maker-checker control: you cannot check spending you recorded yourself.");
    }
    if (expense.supersededBy) throw new ProjectInputError("This expense was corrected. Check the newest version instead.");
    if (expense.checks[0]?.decision === "VERIFIED") throw new ApiError(409, "conflict", "This expense is already verified.");
    const check = await tx.expenseCheck.create({ data: { expenseId: eid, checkerId: actor.id, ...data } });
    await writeAudit(tx, {
      actorId: actor.id,
      entityType: "expense_check",
      entityId: check.id,
      action: "check",
      after: { expenseId: eid, projectId: pid, ...data },
      ...meta,
    });
    return { id: check.id, recordedById: expense.recordedById };
  }).then(async ({ id, recordedById }) => {
    if (data.decision === "QUERIED") await expenseQueried(pid, eid, recordedById);
    return { id };
  });
}

/** Spending that has not been verified yet, oldest first, across the projects they can see. */
export async function listExpenseQueue(
  user: AuthenticatedUser | null | undefined
): Promise<{ queue: ExpenseQueueItem[] }> {
  assertHasRole(user, EXPENSE_QUEUE_ROLES);
  const rows = await prisma.expenseEntry.findMany({
    where: {
      project: staffProjectFilter(user),
      // Spending reported in a field update counts once that update is approved.
      OR: [{ submissionId: null }, { submission: { reviews: { some: { decision: "APPROVED" } } } }],
    },
    orderBy: [{ spentOn: "asc" }, { createdAt: "asc" }],
    include: {
      project: { select: { code: true, name: true } },
      recordedBy: { select: { name: true } },
      checks: { orderBy: [{ checkedAt: "desc" }, { id: "desc" }], take: 1, select: { decision: true } },
    },
  });
  const items: ExpenseQueueItem[] = [];
  for (const row of currentExpenses(rows)) {
    const latest = row.checks[0]?.decision;
    if (latest === "VERIFIED" || row.amount.isZero()) continue;
    const { category, description } = decodeExpense(row.description);
    const grant = await prisma.projectFunding.findFirst({
      where: { projectId: row.projectId },
      orderBy: { createdAt: "asc" },
      select: { grant: { select: { currency: true } } },
    });
    items.push({
      expenseId: row.id,
      projectId: row.projectId,
      projectCode: row.project.code,
      projectName: row.project.name,
      category,
      description,
      amount: row.amount.toFixed(2),
      currency: grant?.grant.currency ?? "INR",
      spentOn: toDateOnly(row.spentOn),
      recordedByName: row.recordedBy.name,
      hasBill: row.documentBlobKey !== null,
      state: latest === "QUERIED" ? "queried" : "unchecked",
    });
  }
  return { queue: items };
}
