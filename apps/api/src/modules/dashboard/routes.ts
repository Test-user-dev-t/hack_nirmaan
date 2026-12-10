import { Router } from "express";
import { EXPENSE_CHECK_ROLES, idSchema, ROLES } from "@nirman/shared";
import { z } from "zod";
import { currentUser, requireProjectAccess, requireSession } from "@/http/middleware";
import { ApiError } from "@/http/errors";
import { prisma } from "@/lib/db";
import { assertHasRole, assertProjectAccess } from "@/lib/permissions";
import { createReadSasUrl } from "@/modules/storage/blob";
import { getDashboardSummary, getKpiProgress } from "./service";
import { getDashboardWork } from "./work";

export const dashboardRouter = Router();
const emptyQuery = z.strictObject({});
const projectParams = z.object({ id: idSchema });
const billParams = projectParams.extend({ expenseId: idSchema });
const workQuery = z.strictObject({ countsOnly: z.literal("true").optional() });

dashboardRouter.get("/summary", requireSession, async (req, res) => {
  const user = currentUser(res);
  assertHasRole(user, ROLES);
  emptyQuery.parse(req.query);
  res.json(await getDashboardSummary(user));
});

dashboardRouter.get("/work", requireSession, async (req, res) => {
  const user = currentUser(res);
  assertHasRole(user, ROLES);
  const { countsOnly } = workQuery.parse(req.query);
  res.json(await getDashboardWork(user, countsOnly === "true"));
});

dashboardRouter.get("/projects/:id/expenses/:expenseId/bill", requireSession, async (req, res) => {
  await assertProjectAccess(currentUser(res), String(req.params.id), EXPENSE_CHECK_ROLES);
  const { id, expenseId } = billParams.parse(req.params);
  emptyQuery.parse(req.query);
  const expense = await prisma.expenseEntry.findFirst({
    where: { id: expenseId, projectId: id },
    select: { documentBlobKey: true },
  });
  if (!expense?.documentBlobKey) throw new ApiError(404, "not_found", "There is no bill attached to this expense.");
  const { url } = await createReadSasUrl(expense.documentBlobKey);
  res.set("Cache-Control", "private, no-store").redirect(url);
});

dashboardRouter.get("/projects/:id/kpis", requireSession, requireProjectAccess, async (req, res) => {
  const { id } = projectParams.parse(req.params);
  emptyQuery.parse(req.query);
  res.json({ kpis: await getKpiProgress(currentUser(res), id) });
});
