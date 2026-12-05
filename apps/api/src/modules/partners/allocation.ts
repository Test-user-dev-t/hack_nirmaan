import { Prisma } from "@prisma/client";
import { ProjectInputError } from "@/modules/projects/errors";

/**
 * Check that a grant can cover a project's allocation. Locks the grant row, so two people
 * allocating at the same moment cannot both pass. Call inside the transaction that writes.
 */
export async function assertGrantCovers(
  tx: Prisma.TransactionClient,
  grantId: string,
  projectId: string | null,
  amount: string,
  field: string
): Promise<void> {
  await tx.$queryRaw`SELECT 1 FROM "donor_grant" WHERE "id" = ${grantId} FOR UPDATE`;
  const grant = await tx.donorGrant.findUnique({
    where: { id: grantId },
    select: { totalAmount: true, currency: true, funding: { select: { projectId: true, amount: true } } },
  });
  if (!grant) throw new ProjectInputError("That grant no longer exists.", field);

  const others = grant.funding
    .filter((row) => row.projectId !== projectId)
    .reduce((sum, row) => sum.add(row.amount), new Prisma.Decimal(0));
  const left = grant.totalAmount.sub(others);
  if (left.lessThan(amount)) {
    throw new ProjectInputError(
      `This grant has only ${grant.currency} ${left.toFixed(2)} left to allocate.`,
      field
    );
  }
}
