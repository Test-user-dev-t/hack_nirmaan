import { Prisma } from "@prisma/client";
import { teamRoleSchema, type CreateTeamInput, type TeamDto, type TeamRole } from "@nirman/shared";
import { ApiError } from "@/http/errors";
import { writeAudit, type AuditRequestMeta } from "@/lib/audit";
import { prisma } from "@/lib/db";
import { plainSearch, type PageRequest } from "@/lib/pagination";

type TeamRow = {
  id: string;
  name: string;
  role: string;
  createdAt: Date;
  updatedAt: Date;
  deactivatedAt: Date | null;
};

type Team = TeamDto & { deactivatedAt: string | null };

function toTeam(row: TeamRow): Team {
  return {
    ...row,
    role: teamRoleSchema.parse(row.role),
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    deactivatedAt: row.deactivatedAt?.toISOString() ?? null,
  };
}

// R0's Prisma model can map this column once the R4 migration is integrated.
export async function lockTeam(tx: Prisma.TransactionClient, id: string): Promise<TeamRow> {
  const [row] = await tx.$queryRaw<TeamRow[]>`SELECT * FROM "team" WHERE id = ${id} FOR UPDATE`;
  if (!row) throw new ApiError(404, "not_found", "Team not found.");
  return row;
}

export async function getTeam(id: string): Promise<Team> {
  const [row] = await prisma.$queryRaw<TeamRow[]>`SELECT * FROM "team" WHERE id = ${id}`;
  if (!row) throw new ApiError(404, "not_found", "Team not found.");
  return toTeam(row);
}

export async function listTeams(page: PageRequest, role: TeamRole | undefined, includeInactive: boolean) {
  const where = Prisma.sql`WHERE (${includeInactive} OR "deactivatedAt" IS NULL)
    AND (${role ?? null}::text IS NULL OR role = ${role ?? null})
    AND name ILIKE ${`%${plainSearch(page.q ?? "")}%`}`;
  const [rows, [count]] = await Promise.all([
    prisma.$queryRaw<TeamRow[]>`SELECT * FROM "team" ${where}
      ORDER BY name, id LIMIT ${page.limit} OFFSET ${page.offset}`,
    prisma.$queryRaw<{ total: number }[]>`SELECT count(*)::int AS total FROM "team" ${where}`,
  ]);
  return { teams: rows.map(toTeam), total: count?.total ?? 0 };
}

function teamNameConflict(error: unknown): never {
  if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
    throw new ApiError(409, "conflict", "This role already has a team with that name.");
  }
  throw error;
}

export async function createTeam(actorId: string, data: CreateTeamInput, meta: AuditRequestMeta) {
  try {
    return await prisma.$transaction(async (tx) => {
      const team = toTeam({ ...await tx.team.create({ data }), deactivatedAt: null });
      await writeAudit(tx, { actorId, entityType: "team", entityId: team.id, action: "create", after: { ...team }, ...meta });
      return team;
    });
  } catch (error) {
    teamNameConflict(error);
  }
}

export async function renameTeam(actorId: string, id: string, name: string, meta: AuditRequestMeta) {
  try {
    return await prisma.$transaction(async (tx) => {
      const before = toTeam(await lockTeam(tx, id));
      if (before.name === name) return before;
      const team = await tx.team.update({ where: { id }, data: { name } });
      const after = toTeam({ ...team, deactivatedAt: before.deactivatedAt ? new Date(before.deactivatedAt) : null });
      await writeAudit(tx, { actorId, entityType: "team", entityId: id, action: "change", before: { ...before }, after: { ...after }, ...meta });
      return after;
    });
  } catch (error) {
    teamNameConflict(error);
  }
}

export async function removeTeam(actorId: string, id: string, meta: AuditRequestMeta) {
  return prisma.$transaction(async (tx) => {
    const row = await lockTeam(tx, id);
    const before = toTeam(row);
    if (row.deactivatedAt) return { deleted: false, team: before };
    if (await tx.user.count({ where: { teamId: id } }) === 0) {
      await tx.team.delete({ where: { id } });
      await writeAudit(tx, { actorId, entityType: "team", entityId: id, action: "remove", before: { ...before }, after: {}, ...meta });
      return { deleted: true, team: null };
    }
    const now = new Date();
    await tx.$executeRaw`UPDATE "team" SET "deactivatedAt" = ${now}, "updatedAt" = ${now} WHERE id = ${id}`;
    const after = toTeam({ ...row, deactivatedAt: now, updatedAt: now });
    await writeAudit(tx, { actorId, entityType: "team", entityId: id, action: "disable", before: { ...before }, after: { ...after }, ...meta });
    return { deleted: false, team: after };
  });
}
