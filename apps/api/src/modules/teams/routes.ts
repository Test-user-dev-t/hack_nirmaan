import { Prisma } from "@prisma/client";
import { Router } from "express";
import {
  ADMIN_ROLES, createTeamSchema, staffRoleSchema, teamParamsSchema, teamQuerySchema,
  updateTeamSchema, type TeamDto,
} from "@nirman/shared";
import { z } from "zod";
import { ApiError } from "@/http/errors";
import { currentUser, jsonBody, requireRoles, requireSession } from "@/http/middleware";
import { auditMeta } from "@/lib/audit";
import { prisma } from "@/lib/db";
import { pageInfo, parsePage, plainSearch } from "@/lib/pagination";
import { lockTeamAssignments } from "./service";

const empty = z.strictObject({});
function toTeam(row: { id: string; name: string; role: string; createdAt: Date; updatedAt: Date }): TeamDto {
  return { ...row, role: staffRoleSchema.parse(row.role), createdAt: row.createdAt.toISOString(), updatedAt: row.updatedAt.toISOString() };
}

async function findTeam(db: Prisma.TransactionClient, id: string) {
  const row = await db.team.findUnique({ where: { id } });
  if (!row) throw new ApiError(404, "not_found", "Team not found.");
  return row;
}

export const teamsRouter = Router();
teamsRouter.use(requireSession, requireRoles(ADMIN_ROLES));

teamsRouter.get("/", async (req, res) => {
  const { role, ...paging } = teamQuerySchema.parse(req.query);
  const page = parsePage(paging);
  const where: Prisma.TeamWhereInput = {
    role,
    ...(page.q ? { name: { contains: plainSearch(page.q), mode: "insensitive" } } : {}),
  };
  const [rows, total] = await Promise.all([
    prisma.team.findMany({ where, orderBy: [{ name: "asc" }, { id: "asc" }], skip: page.offset, take: page.limit }),
    prisma.team.count({ where }),
  ]);
  res.json({ teams: rows.map(toTeam), page: pageInfo(page, total, rows.length) });
});

teamsRouter.get("/:id", async (req, res) => {
  empty.parse(req.query);
  res.json({ team: toTeam(await findTeam(prisma, teamParamsSchema.parse(req.params).id)) });
});

teamsRouter.post("/", jsonBody, async (req, res) => {
  empty.parse(req.query);
  const data = createTeamSchema.parse(req.body);
  const team = await prisma.$transaction(async (tx) => {
    const row = await tx.team.create({ data });
    const team = toTeam(row);
    await tx.auditLog.create({ data: {
      actorId: currentUser(res).id, entityType: "team", entityId: row.id, action: "create",
      afterJson: { ...team }, ...auditMeta(req),
    } });
    return team;
  });
  res.status(201).json({ team });
});

teamsRouter.patch("/:id", jsonBody, async (req, res) => {
  const { id } = teamParamsSchema.parse(req.params);
  empty.parse(req.query);
  const data = updateTeamSchema.parse(req.body);
  const team = await prisma.$transaction(async (tx) => {
    await lockTeamAssignments(tx);
    const before = await findTeam(tx, id);
    if (data.role && data.role !== before.role && await tx.user.count({ where: { teamId: id } })) {
      throw new ApiError(409, "conflict", "Remove all team assignments before changing the team's role.");
    }
    const team = toTeam(await tx.team.update({ where: { id }, data }));
    await tx.auditLog.create({ data: {
      actorId: currentUser(res).id, entityType: "team", entityId: id, action: "change",
      beforeJson: { ...toTeam(before) }, afterJson: { ...team }, ...auditMeta(req),
    } });
    return team;
  });
  res.json({ team });
});

teamsRouter.delete("/:id", async (req, res) => {
  const { id } = teamParamsSchema.parse(req.params);
  empty.parse(req.query);
  await prisma.$transaction(async (tx) => {
    await lockTeamAssignments(tx);
    const before = await findTeam(tx, id);
    if (await tx.user.count({ where: { teamId: id } })) {
      throw new ApiError(409, "conflict", "Remove all team assignments before deleting the team.");
    }
    await tx.team.delete({ where: { id } });
    await tx.auditLog.create({ data: {
      actorId: currentUser(res).id, entityType: "team", entityId: id, action: "remove",
      beforeJson: { ...toTeam(before) }, ...auditMeta(req),
    } });
  });
  res.sendStatus(204);
});

teamsRouter.use(((error, _req, _res, next) => {
  if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
    return next(new ApiError(409, "conflict", "A team with this name already exists for that role."));
  }
  next(error);
}) satisfies import("express").ErrorRequestHandler);
