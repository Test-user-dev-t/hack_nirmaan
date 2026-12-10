import { EXPENSE_CHECK_ROLES, idSchema } from "@nirman/shared";
import { ApiError } from "@/http/errors";
import { prisma } from "@/lib/db";
import { pageOf, parsePage } from "@/lib/pagination";
import { assertHasRole, assertProjectAccess, type AuthenticatedUser } from "@/lib/permissions";
import { listExpenseQueue } from "@/modules/money/checks";
import { createReadSasUrl } from "@/modules/storage/blob";

export async function listInboxExpenses(user: AuthenticatedUser, query: unknown) {
  assertHasRole(user, EXPENSE_CHECK_ROLES);
  const page = parsePage(query);
  const { queue } = await listExpenseQueue(user);
  const ownExpenses = await prisma.expenseEntry.findMany({
    where: { id: { in: queue.map(({ expenseId }) => expenseId) }, recordedById: user.id },
    select: { id: true },
  });
  const own = new Set(ownExpenses.map(({ id }) => id));
  const { items, page: info } = pageOf(queue.filter(({ expenseId }) => !own.has(expenseId)), page);
  return { queue: items, page: info };
}

export async function expenseBillLink(user: AuthenticatedUser, projectId: string, expenseId: string) {
  await assertProjectAccess(user, projectId, EXPENSE_CHECK_ROLES);
  const row = await prisma.expenseEntry.findFirst({
    where: {
      id: idSchema.parse(expenseId),
      projectId: idSchema.parse(projectId),
      OR: [{ submissionId: null }, { submission: { reviews: { some: { decision: "APPROVED" } } } }],
    },
    select: { documentBlobKey: true },
  });
  if (!row?.documentBlobKey) throw new ApiError(404, "not_found", "No bill is attached to this expense.");
  return createReadSasUrl(row.documentBlobKey);
}
