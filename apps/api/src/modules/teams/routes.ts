import { Router, type RequestHandler } from "express";
import { z } from "zod";
import { ADMIN_ROLES, createTeamSchema, idSchema, teamListQuerySchema, updateTeamSchema } from "@nirman/shared";
import { currentUser, emptyInput, jsonBody, optionalJsonBody, requireSession } from "@/http/middleware";
import { auditMeta } from "@/lib/audit";
import { pageInfo, parsePage } from "@/lib/pagination";
import { assertHasRole } from "@/lib/permissions";
import { createTeam, getTeam, listTeams, removeTeam, renameTeam } from "./service";

const requireAdmin: RequestHandler = (_req, res, next) => {
  assertHasRole(currentUser(res), ADMIN_ROLES);
  next();
};

const listQuery = teamListQuerySchema.extend({
  includeInactive: z.enum(["true", "false"]).optional().transform((value) => value === "true"),
});

export const teamsRouter = Router();
teamsRouter.use(requireSession, requireAdmin);

teamsRouter.get("/", async (req, res) => {
  const query = listQuery.parse(req.query);
  const page = parsePage(query);
  const { teams, total } = await listTeams(page, query.role, query.includeInactive);
  res.json({ teams, page: pageInfo(page, total, teams.length) });
});

teamsRouter.post("/", jsonBody, async (req, res) => {
  emptyInput.parse(req.query);
  const team = await createTeam(currentUser(res).id, createTeamSchema.parse(req.body), auditMeta(req));
  res.status(201).json({ team });
});

teamsRouter.get("/:teamId", async (req, res) => {
  emptyInput.parse(req.query);
  res.json({ team: await getTeam(idSchema.parse(req.params.teamId)) });
});

teamsRouter.put("/:teamId", jsonBody, async (req, res) => {
  const id = idSchema.parse(req.params.teamId);
  emptyInput.parse(req.query);
  const { name } = updateTeamSchema.parse(req.body);
  res.json({ team: await renameTeam(currentUser(res).id, id, name, auditMeta(req)) });
});

teamsRouter.delete("/:teamId", optionalJsonBody, async (req, res) => {
  const id = idSchema.parse(req.params.teamId);
  emptyInput.parse(req.query);
  emptyInput.parse(req.body ?? {});
  res.json(await removeTeam(currentUser(res).id, id, auditMeta(req)));
});
