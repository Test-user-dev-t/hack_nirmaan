import { Prisma } from "@prisma/client";
import {
  MANAGER_ROLES,
  idSchema,
  parseDateOnly,
  utilisationCertificateQuerySchema,
} from "@nirman/shared";
import { z } from "zod";
import { ApiError } from "@/http/errors";
import { prisma } from "@/lib/db";
import { AuthorizationError, assertHasRole, staffProjectFilter, type AuthenticatedUser } from "@/lib/permissions";
import { decodeExpense } from "@/modules/money/encoding";
import { countableSubmissions } from "@/modules/progress/approved-data";

const paramsSchema = z.strictObject({ grantId: idSchema });
const ZERO = new Prisma.Decimal(0);

async function loadGrant(grantId: string, user: AuthenticatedUser) {
  const projectAccess = { project: staffProjectFilter(user) };
  return prisma.donorGrant.findFirst({
    where: { id: grantId, ...(user.role === "admin" ? {} : { funding: { some: projectAccess, every: projectAccess } }) },
    select: {
      title: true,
      currency: true,
      partner: { select: { name: true } },
      funding: {
        where: projectAccess,
        select: { projectId: true, project: { select: { _count: { select: { funding: true } } } } },
      },
    },
  });
}

async function approvedExpenses(projectIds: string[], period: Prisma.DateTimeFilter) {
  const rows = await prisma.expenseEntry.findMany({
    where: { projectId: { in: projectIds }, spentOn: period, supersededBy: null, amount: { not: 0 } },
    select: {
      projectId: true,
      amount: true,
      description: true,
      submissionId: true,
      checks: { orderBy: [{ checkedAt: "desc" }, { id: "desc" }], take: 1, select: { decision: true } },
    },
  });
  const verified = rows.filter((row) => row.checks[0]?.decision === "VERIFIED");
  const fieldProjects = new Set(verified.flatMap((row) => row.submissionId ? [row.projectId] : []));
  const countable = new Set((await Promise.all([...fieldProjects].map(async (projectId) =>
    (await countableSubmissions(projectId)).map(({ id }) => id)
  ))).flat());
  return verified.filter((row) => !row.submissionId || countable.has(row.submissionId));
}

export async function getUtilisationCertificate(
  user: AuthenticatedUser,
  params: { grantId: string },
  query: unknown,
) {
  assertHasRole(user, MANAGER_ROLES);
  // Partnership must reach every linked project to see grant-wide totals. Check before parsing inputs.
  const accessibleGrant = user.role === "partnership" ? await loadGrant(params.grantId.trim(), user) : null;
  if (user.role === "partnership" && !accessibleGrant) {
    throw new AuthorizationError("You need access to every linked project to download this certificate.");
  }
  const { grantId } = paramsSchema.parse(params);
  const { fy, format } = utilisationCertificateQuerySchema.parse(query);
  const grant = accessibleGrant ?? await loadGrant(grantId, user);
  if (!grant) throw new ApiError(404, "not_found", "Grant not found.");

  const year = Number(fy.slice(0, 4));
  const start = parseDateOnly(`${year}-04-01`);
  const end = parseDateOnly(`${year + 1}-03-31`);
  const period = { gte: start, lte: end };
  const projectIds = grant.funding.map(({ projectId }) => projectId);
  const [receipts, expenses] = await Promise.all([
    prisma.fundReceipt.aggregate({
      where: { grantId, projectId: { in: projectIds }, receivedOn: period },
      _sum: { amount: true },
    }),
    approvedExpenses(projectIds, period),
  ]);

  const coFunded = new Set(grant.funding.filter(({ project }) => project._count.funding > 1).map(({ projectId }) => projectId));
  const byCategory = new Map<string, Prisma.Decimal>();
  let hasUnattributedSpending = false;
  let spent = ZERO;
  for (const expense of expenses) {
    if (coFunded.has(expense.projectId)) {
      hasUnattributedSpending = true;
      continue;
    }
    const { category } = decodeExpense(expense.description);
    byCategory.set(category, (byCategory.get(category) ?? ZERO).add(expense.amount));
    spent = spent.add(expense.amount);
  }
  const received = receipts._sum.amount ?? ZERO;
  return {
    title: grant.title,
    partnerName: grant.partner.name,
    currency: grant.currency,
    fy, format, start, end, hasUnattributedSpending,
    received: received.toFixed(2),
    spent: spent.toFixed(2),
    balance: received.sub(spent).toFixed(2),
    categories: [...byCategory].sort(([a], [b]) => a.localeCompare(b))
      .map(([category, total]) => ({ category, amount: total.toFixed(2) })),
  };
}

export type UtilisationCertificate = Awaited<ReturnType<typeof getUtilisationCertificate>>;
