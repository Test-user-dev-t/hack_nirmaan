import { MANAGER_ROLES } from "@nirman/shared";
import { Router } from "express";
import { currentUser, jsonBody, requireRoles, requireSession } from "@/http/middleware";
import { auditMeta } from "@/lib/audit";
import {
  createExpenseCategory,
  createReportKind,
  listExpenseCategories,
  listReportKinds,
  setExpenseCategoryArchived,
  setReportKindArchived,
} from "./service";

const withArchived = (query: object) => (query as { includeArchived?: string }).includeArchived === "true";

/** Mounted at /api/catalog. Staff read; partnership manages. */
export const catalogRouter = Router();
catalogRouter.use(requireSession);

catalogRouter.get("/expense-categories", async (req, res) => {
  res.json(await listExpenseCategories(currentUser(res), withArchived(req.query)));
});
catalogRouter.post("/expense-categories", requireRoles(MANAGER_ROLES), jsonBody, async (req, res) => {
  res.status(201).json(await createExpenseCategory(currentUser(res), req.body, auditMeta(req)));
});
catalogRouter.post("/expense-categories/:id/archive", async (req, res) => {
  res.json(await setExpenseCategoryArchived(currentUser(res), String(req.params.id), true, auditMeta(req)));
});
catalogRouter.post("/expense-categories/:id/restore", async (req, res) => {
  res.json(await setExpenseCategoryArchived(currentUser(res), String(req.params.id), false, auditMeta(req)));
});

catalogRouter.get("/report-kinds", async (req, res) => {
  res.json(await listReportKinds(currentUser(res), withArchived(req.query)));
});
catalogRouter.post("/report-kinds", requireRoles(MANAGER_ROLES), jsonBody, async (req, res) => {
  res.status(201).json(await createReportKind(currentUser(res), req.body, auditMeta(req)));
});
catalogRouter.post("/report-kinds/:id/archive", async (req, res) => {
  res.json(await setReportKindArchived(currentUser(res), String(req.params.id), true, auditMeta(req)));
});
catalogRouter.post("/report-kinds/:id/restore", async (req, res) => {
  res.json(await setReportKindArchived(currentUser(res), String(req.params.id), false, auditMeta(req)));
});
