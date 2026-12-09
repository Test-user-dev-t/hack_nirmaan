import { Prisma } from "@prisma/client";
import {
  EXPENSE_ROLES,
  RECEIPT_ROLES,
  ROLES,
  idSchema,
  lineItemExpenseSchema,
  readUrlQuerySchema,
  receiptCorrectionSchema,
  receiptSchema,
  toDateOnly,
  type ExpenseRow,
  type ProjectMoney,
  type ReceiptRow,
} from "@nirman/shared";
import { ApiError } from "@/http/errors";
import { writeAudit, type AuditRequestMeta } from "@/lib/audit";
import { prisma } from "@/lib/db";
import { assertProjectAccess, type AuthenticatedUser } from "@/lib/permissions";
import { assertSpendAllowed } from "./restrictions";
import { ProjectInputError } from "@/modules/projects/errors";
import { today } from "@/modules/projects/today";
import { activeExpenseCategoryNames, assertExpenseCategory } from "@/modules/catalog/service";
import { assertInstalmentOpen } from "@/modules/partners/instalments";
import { countableSubmissions } from "@/modules/progress/approved-data";
import { assertOwnedBlobKey } from "@/modules/storage/service";
import { currentExpenses, spendingByCategory, summarizeMoney } from "./balances";
import { decodeExpense, encodeExpense, reversalReference, reversedReceiptId } from "./encoding";

function notInFuture(date: Date, field: string): void {
  if (date.getTime() > today().getTime()) throw new ProjectInputError("The date cannot be in the future.", field);
}

async function loadFunding(projectId: string) {
  const rows = await prisma.projectFunding.findMany({
    where: { projectId },
    orderBy: { createdAt: "asc" },
    include: { grant: { select: { id: true, title: true, currency: true, fundOrigin: true, partner: { select: { name: true } } } } },
  });
  return {
    currency: rows[0]?.grant.currency ?? "INR",
    funding: rows.map((row) => ({
      grantId: row.grantId,
      title: row.grant.title,
      partnerName: row.grant.partner.name,
      fundOrigin: row.grant.fundOrigin,
      allocated: row.amount,
    })),
  };
}

/**
 * Spending reported inside a field update counts once that update is verified and not replaced by
 * a correction (the correction carries its own lines). Staff-recorded spending counts as before.
 */
export async function countedProjectExpenses<T extends { id: string; supersedesId: string | null; submissionId: string | null }>(
  projectId: string,
  expenses: readonly T[],
): Promise<T[]> {
  if (!expenses.some((e) => e.submissionId)) return currentExpenses(expenses);
  const countable = new Set((await countableSubmissions(projectId)).map((row) => row.id));
  return currentExpenses(expenses.filter((row) => !row.submissionId || countable.has(row.submissionId)));
}

/** Funds and spending for one project, as of a date (inclusive) or now. */
export async function loadMoneyTotals(projectId: string, until?: Date, periodStart?: Date) {
  const [{ currency, funding }, receipts, expenses] = await Promise.all([
    loadFunding(projectId),
    prisma.fundReceipt.findMany({ where: { projectId, ...(until ? { receivedOn: { lte: until } } : {}) } }),
    prisma.expenseEntry.findMany({ where: { projectId } }),
  ]);
  // A correction replaces its original wherever it is dated, so filter by date after resolving.
  const current = (await countedProjectExpenses(projectId, expenses)).filter((e) => !until || e.spentOn.getTime() <= until.getTime());
  const asInput = current.map((e) => ({ ...e, supersedesId: null, category: decodeExpense(e.description).category }));
  const inPeriod = new Set(
    current.filter((e) => periodStart && e.spentOn.getTime() >= periodStart.getTime()).map((e) => e.id)
  );
  const totals = summarizeMoney(funding, receipts, asInput);
  const byCategory = spendingByCategory(asInput, inPeriod);
  const spentInPeriod = asInput
    .filter((e) => inPeriod.has(e.id))
    .reduce((total, e) => total.add(e.amount), new Prisma.Decimal(0))
    .toFixed(2);
  return { currency, ...totals, byCategory, spentInPeriod };
}

type ExpenseWithActivity = ExpenseRow & { activityId: string | null; hasEvidence: boolean };
const expenseWithEvidenceSchema = lineItemExpenseSchema.safeExtend({
  documentBlobKey: readUrlQuerySchema.shape.blobName.nullish(),
});

export async function getProjectMoney(
  user: AuthenticatedUser | null | undefined,
  projectId: string
): Promise<ProjectMoney & { expenses: ExpenseWithActivity[] }> {
  await assertProjectAccess(user, projectId, ROLES);
  const id = idSchema.parse(projectId);
  const [totals, funding, receipts, expenses, milestones, expenseCategories] = await Promise.all([
    loadMoneyTotals(id),
    loadFunding(id),
    prisma.fundReceipt.findMany({
      where: { projectId: id },
      orderBy: [{ receivedOn: "desc" }, { createdAt: "desc" }],
      include: { grant: { select: { title: true } }, recordedBy: { select: { name: true } } },
    }),
    prisma.expenseEntry.findMany({
      where: { projectId: id },
      orderBy: [{ spentOn: "desc" }, { createdAt: "desc" }],
      include: {
        milestone: { select: { title: true } },
        recordedBy: { select: { name: true } },
        supersededBy: { select: { id: true } },
        checks: {
          orderBy: [{ checkedAt: "desc" }, { id: "desc" }],
          take: 1,
          include: { checker: { select: { name: true } } },
        },
      },
    }),
    prisma.milestone.findMany({ where: { projectId: id }, orderBy: { targetDate: "asc" }, select: { id: true, title: true } }),
    activeExpenseCategoryNames(),
  ]);

  const reversedBy = new Map<string, string>();
  for (const row of receipts) {
    const original = reversedReceiptId(row.reference);
    if (original) reversedBy.set(original, row.id);
  }
  const receiptRows: ReceiptRow[] = receipts.map((row) => ({
    id: row.id,
    grantId: row.grantId,
    grantTitle: row.grant.title,
    amount: row.amount.toFixed(2),
    receivedOn: toDateOnly(row.receivedOn),
    reference: row.reference,
    instalmentId: row.instalmentId,
    recordedByName: row.recordedBy.name,
    createdAt: row.createdAt.toISOString(),
    reversesId: reversedReceiptId(row.reference),
    reversedById: reversedBy.get(row.id) ?? null,
  }));
  const expenseRows: ExpenseWithActivity[] = expenses.map((row) => ({
    id: row.id,
    ...decodeExpense(row.description),
    amount: row.amount.toFixed(2),
    spentOn: toDateOnly(row.spentOn),
    activityId: row.activityId,
    hasEvidence: row.documentBlobKey !== null,
    milestoneId: row.milestoneId,
    milestoneTitle: row.milestone?.title ?? null,
    recordedByName: row.recordedBy.name,
    createdAt: row.createdAt.toISOString(),
    supersedesId: row.supersedesId,
    supersededById: row.supersededBy?.id ?? null,
    check: row.checks[0]
      ? {
          decision: row.checks[0].decision,
          note: row.checks[0].note,
          checkedByName: row.checks[0].checker.name,
          checkedAt: row.checks[0].checkedAt.toISOString(),
        }
      : null,
  }));

  return {
    currency: totals.currency,
    received: totals.received,
    spent: totals.spent,
    balance: totals.balance,
    grants: totals.grants,
    receipts: receiptRows,
    expenses: expenseRows,
    expenseCategories,
    grantOptions: funding.funding.map((f) => ({ id: f.grantId, label: `${f.partnerName}: ${f.title}` })),
    milestoneOptions: milestones.map((m) => ({ id: m.id, label: m.title })),
  };
}

async function assertGrantFundsProject(projectId: string, grantId: string): Promise<void> {
  const linked = await prisma.projectFunding.count({ where: { projectId, grantId } });
  if (!linked) throw new ProjectInputError("This grant does not fund this project.", "grantId");
}

/** Record money received from a donor. */
export async function recordReceipt(
  user: AuthenticatedUser | null | undefined,
  projectId: string,
  input: unknown
): Promise<{ id: string }> {
  const actor = await assertProjectAccess(user, projectId, RECEIPT_ROLES);
  const id = idSchema.parse(projectId);
  const data = receiptSchema.parse(input);
  notInFuture(data.receivedOn, "receivedOn");
  await assertGrantFundsProject(id, data.grantId);
  if (data.instalmentId) await assertInstalmentOpen(prisma, data.instalmentId, data.grantId);
  return prisma.$transaction(async (tx) => {
    const row = await tx.fundReceipt.create({ data: { ...data, projectId: id, recordedById: actor.id } });
    await writeAudit(tx, { actorId: actor.id, entityType: "fund_receipt", entityId: row.id, action: "create", after: { projectId: id, ...data } });
    return { id: row.id };
  });
}

/**
 * Correct a receipt. Receipts are never changed: a reversal row with the opposite amount
 * cancels the original, and (unless cancelling) a new row records the right figures.
 */
export async function correctReceipt(
  user: AuthenticatedUser | null | undefined,
  projectId: string,
  receiptId: string,
  input: unknown
): Promise<{ id: string | null; reversalId: string }> {
  const actor = await assertProjectAccess(user, projectId, RECEIPT_ROLES);
  const id = idSchema.parse(projectId);
  const originalId = idSchema.parse(receiptId);
  const data = receiptCorrectionSchema.parse(input);
  const replacement = data.cancel === true ? null : { grantId: data.grantId, amount: data.amount, receivedOn: data.receivedOn, reference: data.reference, instalmentId: data.instalmentId };
  if (replacement) {
    notInFuture(replacement.receivedOn, "receivedOn");
    await assertGrantFundsProject(id, replacement.grantId);
    if (replacement.instalmentId) await assertInstalmentOpen(prisma, replacement.instalmentId, replacement.grantId);
  }

  return prisma.$transaction(async (tx) => {
    // One correction at a time per receipt.
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`receipt:${originalId}`}))`;
    const original = await tx.fundReceipt.findFirst({ where: { id: originalId, projectId: id } });
    if (!original) throw new ApiError(404, "not_found", "Receipt not found.");
    if (reversedReceiptId(original.reference)) throw new ProjectInputError("A reversal cannot be corrected.");
    const reference = reversalReference(original.id);
    if (await tx.fundReceipt.count({ where: { projectId: id, reference } })) {
      throw new ProjectInputError("This receipt was already corrected.");
    }
    const reversal = await tx.fundReceipt.create({
      data: {
        projectId: id,
        grantId: original.grantId,
        amount: original.amount.negated(),
        receivedOn: original.receivedOn,
        reference,
        // The reversal settles the same instalment as the original, so the two net to nothing.
        instalmentId: original.instalmentId,
        recordedById: actor.id,
      },
    });
    const replacementId = replacement
      ? (await tx.fundReceipt.create({ data: { ...replacement, projectId: id, recordedById: actor.id } })).id
      : null;
    await writeAudit(tx, {
      actorId: actor.id,
      entityType: "fund_receipt",
      entityId: original.id,
      action: "correct",
      before: { amount: original.amount.toFixed(2), grantId: original.grantId, receivedOn: toDateOnly(original.receivedOn) },
      after: { reversalId: reversal.id, replacementId },
    });
    return { id: replacementId, reversalId: reversal.id };
  });
}

/** Record spending, or correct an entry (supersedesId). An amount of 0 cancels the original. */
export async function recordExpense(
  user: AuthenticatedUser | null | undefined,
  projectId: string,
  input: unknown,
  meta: AuditRequestMeta = {},
): Promise<{ id: string }> {
  const actor = await assertProjectAccess(user, projectId, EXPENSE_ROLES);
  const id = idSchema.parse(projectId);
  const data = expenseWithEvidenceSchema.parse(input);
  await assertExpenseCategory(data.category);
  await assertSpendAllowed(prisma, id, data.category);
  notInFuture(data.spentOn, "spentOn");
  if (data.milestoneId && !(await prisma.milestone.count({ where: { id: data.milestoneId, projectId: id } }))) {
    throw new ProjectInputError("Choose a milestone from this project.", "milestoneId");
  }
  if (data.documentBlobKey) {
    assertOwnedBlobKey(actor, data.documentBlobKey);
    const upload = await prisma.uploadedPhoto.findUnique({
      where: { blobName: data.documentBlobKey, uploadedById: actor.id }, select: { id: true },
    });
    if (!upload) throw new ProjectInputError("Confirm your uploaded bill before recording this expense.", "documentBlobKey");
  }
  try {
    return await prisma.$transaction(async (tx) => {
      const original = await expenseBeingCorrected(tx, id, data.supersedesId);
      const activityId = data.activityId === undefined ? original?.activityId ?? null : data.activityId;
      const milestoneId = await expenseMilestone(tx, id, activityId, data.milestoneId);
      const row = await tx.expenseEntry.create({
        data: {
          projectId: id,
          milestoneId,
          activityId,
          documentBlobKey: data.documentBlobKey,
          amount: data.amount,
          spentOn: data.spentOn,
          description: encodeExpense(data.category, data.description),
          supersedesId: data.supersedesId,
          recordedById: actor.id,
        },
      });
      await writeAudit(tx, {
        actorId: actor.id,
        entityType: "expense_entry",
        entityId: row.id,
        action: data.supersedesId ? "correct" : "create",
        after: { projectId: id, ...data, activityId, milestoneId },
        ...meta,
      });
      return { id: row.id };
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      throw new ProjectInputError("This expense was already corrected. Correct the newest version.");
    }
    throw error;
  }
}

async function expenseBeingCorrected(tx: Prisma.TransactionClient, projectId: string, supersedesId: string | null) {
  if (!supersedesId) return null;
  const original = await tx.expenseEntry.findFirst({
    where: { id: supersedesId, projectId },
    select: { activityId: true, supersededBy: { select: { id: true } } },
  });
  if (!original) throw new ProjectInputError("That expense is not part of this project.", "supersedesId");
  if (original.supersededBy) throw new ProjectInputError("This expense was already corrected. Correct the newest version.");
  return original;
}

async function expenseMilestone(
  tx: Prisma.TransactionClient, projectId: string, activityId: string | null, milestoneId: string | null,
): Promise<string | null> {
  if (!activityId) return milestoneId;
  const activity = await tx.activity.findFirst({
    where: { id: activityId, milestone: { projectId } }, select: { milestoneId: true },
  });
  if (!activity) throw new ProjectInputError("Choose a line item from this project.", "activityId");
  if (milestoneId && milestoneId !== activity.milestoneId) {
    throw new ProjectInputError("Choose the milestone that contains this line item.", "milestoneId");
  }
  return activity.milestoneId;
}
