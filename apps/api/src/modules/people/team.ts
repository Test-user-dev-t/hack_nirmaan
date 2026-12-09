import { ROLES, type UpdateUserTeamInput, type UserTeamDto } from "@nirman/shared";
import { ApiError } from "@/http/errors";
import { writeAudit, type AuditRequestMeta } from "@/lib/audit";
import { prisma } from "@/lib/db";
import type { AuthenticatedUser } from "@/lib/permissions";
import { lockTeamAssignments } from "@/modules/teams/service";

const assignmentSelect = { id: true, role: true, teamId: true, jobTitle: true } as const;

function assignment(row: { id: string; teamId: string | null; jobTitle: string | null }): UserTeamDto {
  return { userId: row.id, teamId: row.teamId, jobTitle: row.jobTitle };
}

export async function getUserTeam(userId: string): Promise<UserTeamDto> {
  const user = await prisma.user.findUnique({
    where: { id: userId, role: { in: [...ROLES] } }, select: assignmentSelect,
  });
  if (!user) throw new ApiError(404, "not_found", "Staff account not found.");
  return assignment(user);
}

export async function updateUserTeam(
  actor: AuthenticatedUser,
  userId: string,
  data: UpdateUserTeamInput,
  meta: AuditRequestMeta,
): Promise<UserTeamDto> {
  return prisma.$transaction(async (tx) => {
    await lockTeamAssignments(tx);
    const before = await tx.user.findUnique({
      where: { id: userId, role: { in: [...ROLES] } }, select: assignmentSelect,
    });
    if (!before) throw new ApiError(404, "not_found", "Staff account not found.");
    if (data.teamId) {
      const team = await tx.team.findUnique({ where: { id: data.teamId }, select: { role: true } });
      if (team?.role !== before.role) {
        throw new ApiError(400, "invalid_input", "Choose a team that matches this person's role.", {
          teamId: "Choose a team that matches this person's role.",
        });
      }
    }
    const after = await tx.user.update({ where: { id: userId }, data, select: assignmentSelect });
    await writeAudit(tx, {
      actorId: actor.id, entityType: "user", entityId: userId, action: "assign",
      before: { ...assignment(before) }, after: { ...assignment(after) }, ...meta,
    });
    return assignment(after);
  });
}
