import type { Prisma } from "@prisma/client";

/** Serialize team role changes and deletions with changes to user assignments and roles. */
export async function lockTeamAssignments(tx: Prisma.TransactionClient): Promise<void> {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('team-assignments'))`;
}
