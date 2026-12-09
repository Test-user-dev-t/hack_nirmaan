import type { Prisma, ProjectRole } from "@prisma/client";

type Db = Pick<Prisma.TransactionClient, "projectMember" | "partnerContact">;

/** Active staff holding one of these project roles on the project. */
export async function projectTeam(db: Db, projectId: string, roles: readonly ProjectRole[]): Promise<string[]> {
  const rows = await db.projectMember.findMany({
    where: { projectId, role: { in: [...roles] }, user: { disabledAt: null } },
    select: { userId: true },
  });
  return rows.map((row) => row.userId);
}

/** Funder contacts (not revoked) of the funders that fund the project, or of one funder. */
export async function funderContacts(db: Db, projectId: string, partnerId?: string): Promise<string[]> {
  const rows = await db.partnerContact.findMany({
    where: {
      revokedAt: null,
      user: { disabledAt: null },
      ...(partnerId ? { partnerId } : {}),
      partner: { grants: { some: { funding: { some: { projectId } } } } },
    },
    select: { userId: true },
  });
  return rows.map((row) => row.userId);
}
