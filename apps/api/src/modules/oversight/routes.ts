import { Router } from "express";
import { z } from "zod";
import { ADMIN_ROLES } from "@nirman/shared";
import { currentUser, requireRoles, requireSession } from "@/http/middleware";
import { listOversightFlags } from "./service";

export const oversightRouter = Router();
const emptyInput = z.strictObject({});

oversightRouter.get("/flags", requireSession, requireRoles(ADMIN_ROLES), async (req, res) => {
  emptyInput.parse(req.params);
  emptyInput.parse(req.query);
  res.json({ flags: await listOversightFlags(currentUser(res)) });
});
