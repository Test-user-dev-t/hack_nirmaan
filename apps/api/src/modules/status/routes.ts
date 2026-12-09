import { Router } from "express";
import { ROLES, portfolioRagQuerySchema } from "@nirman/shared";
import { currentUser, requireRoles, requireSession } from "@/http/middleware";
import { getPortfolioRag } from "./portfolio-rag";

export const portfolioRagRouter = Router();

portfolioRagRouter.get("/rag", requireSession, requireRoles(ROLES), async (req, res) => {
  const filters = portfolioRagQuerySchema.parse(req.query);
  res.json(await getPortfolioRag(currentUser(res), filters));
});
