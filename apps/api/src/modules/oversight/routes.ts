import { Router } from "express";
import { idSchema, pageQuerySchema } from "@nirman/shared";
import { currentUser, requireSession } from "@/http/middleware";
import { parsePage } from "@/lib/pagination";
import { assertHasRole, assertProjectAccess } from "@/lib/permissions";
import { listOversightFlags } from "./service";

const oversightRoles = ["admin", "partnership"] as const;
const querySchema = pageQuerySchema.omit({ q: true }).extend({ projectId: idSchema.optional() }).strict();

export const oversightRouter = Router();

oversightRouter.get("/flags", requireSession, async (req, res) => {
  const user = currentUser(res);
  assertHasRole(user, oversightRoles);
  if (typeof req.query.projectId === "string") await assertProjectAccess(user, req.query.projectId, oversightRoles);
  const { projectId, ...paging } = querySchema.parse(req.query);
  res.json(await listOversightFlags(user, parsePage(paging), projectId));
});
