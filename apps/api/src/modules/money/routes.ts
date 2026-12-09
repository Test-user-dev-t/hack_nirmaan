import { pageOf, parsePage } from "@/lib/pagination";
import { Router } from "express";
import { z } from "zod";
import { EXPENSE_CHECK_ROLES, EXPENSE_ROLES, PARTNERSHIP_VIEW_ROLES, RECEIPT_ROLES, idSchema, pageQuerySchema, projectBudgetParamsSchema } from "@nirman/shared";
import { currentUser, jsonBody, requireProjectAccess, requireRoles, requireSession } from "@/http/middleware";
import { auditMeta } from "@/lib/audit";
import { getProjectBudget } from "./budget";
import { createExpenseCheck, listExpenseQueue } from "./checks";
import { LINE_ITEM_PLANNING_ROLES, updateLineItemBudget } from "./line-items";
import { correctReceipt, getProjectMoney, recordExpense, recordReceipt } from "./service";

const emptyInput = z.strictObject({});
const receiptParams = projectBudgetParamsSchema.extend({ receiptId: idSchema });
const expenseParams = projectBudgetParamsSchema.extend({ expenseId: idSchema });

const moneyRouter = Router({ mergeParams: true });
moneyRouter.use(requireSession, requireProjectAccess);

moneyRouter.get("/", async (req, res) => {
  const { id } = projectBudgetParamsSchema.parse(req.params);
  emptyInput.parse(req.query);
  res.json(await getProjectMoney(currentUser(res), id));
});
moneyRouter.post("/receipts", requireRoles(RECEIPT_ROLES), jsonBody, async (req, res) => {
  const { id } = projectBudgetParamsSchema.parse(req.params);
  emptyInput.parse(req.query);
  res.status(201).json(await recordReceipt(currentUser(res), id, req.body));
});
moneyRouter.post("/receipts/:receiptId/correct", requireRoles(RECEIPT_ROLES), jsonBody, async (req, res) => {
  const { id, receiptId } = receiptParams.parse(req.params);
  emptyInput.parse(req.query);
  res.status(201).json(await correctReceipt(currentUser(res), id, receiptId, req.body));
});
moneyRouter.post("/expenses", requireRoles(EXPENSE_ROLES), jsonBody, async (req, res) => {
  const { id } = projectBudgetParamsSchema.parse(req.params);
  emptyInput.parse(req.query);
  res.status(201).json(await recordExpense(currentUser(res), id, req.body, auditMeta(req)));
});
moneyRouter.post("/expenses/:expenseId/checks", requireRoles(EXPENSE_CHECK_ROLES), jsonBody, async (req, res) => {
  const { id, expenseId } = expenseParams.parse(req.params);
  emptyInput.parse(req.query);
  res.status(201).json(await createExpenseCheck(currentUser(res), id, expenseId, req.body, auditMeta(req)));
});

/** Mounted at /api/projects/:id. */
export const projectMoneyRouter = Router({ mergeParams: true });
projectMoneyRouter.use("/money", moneyRouter);
projectMoneyRouter.get("/budget", requireSession, requireProjectAccess, async (req, res) => {
  const { id } = projectBudgetParamsSchema.parse(req.params);
  emptyInput.parse(req.query);
  res.json(await getProjectBudget(currentUser(res), id));
});

projectMoneyRouter.patch("/budget/activities/:activityId", requireSession, requireRoles(LINE_ITEM_PLANNING_ROLES), requireProjectAccess, jsonBody, async (req, res) => {
  emptyInput.parse(req.query);
  res.json(await updateLineItemBudget(
    currentUser(res),
    { projectId: String(req.params.id), activityId: req.params.activityId },
    req.body,
    auditMeta(req)
  ));
});

/** Mounted at /api/expense-checks. Spending that still needs checking against its bill. */
export const financeRouter = Router();
financeRouter.use(requireSession, requireRoles(PARTNERSHIP_VIEW_ROLES));

financeRouter.get("/queue", async (req, res) => {
  emptyInput.parse(req.params);
  const page = parsePage(pageQuerySchema.strict().parse(req.query));
  const { items, page: info } = pageOf((await listExpenseQueue(currentUser(res))).queue, page);
  res.json({ queue: items, page: info });
});
