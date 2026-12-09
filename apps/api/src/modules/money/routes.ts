import { Router, type RequestHandler } from "express";
import {
  emptyInputSchema, EXPENSE_CHECK_ROLES, EXPENSE_ROLES, idParamsSchema, idSchema, RECEIPT_ROLES, ROLES, type Role,
} from "@nirman/shared";
import { currentUser, jsonBody, requireSession } from "@/http/middleware";
import { auditMeta } from "@/lib/audit";
import { pageOf, parsePage } from "@/lib/pagination";
import { assertHasRole, assertProjectAccess } from "@/lib/permissions";
import { getProjectBudget } from "./budget";
import { createExpenseCheck, listExpenseQueue } from "./checks";
import { correctReceipt, getProjectMoney, recordExpense, recordReceipt } from "./service";

const receiptParams = idParamsSchema.extend({ receiptId: idSchema });
const expenseParams = idParamsSchema.extend({ expenseId: idSchema });
const access = (roles: readonly Role[]): RequestHandler => async (req, res, next) => {
  await assertProjectAccess(currentUser(res), String(req.params.id), roles);
  next();
};

/** Mounted at /api/projects/:id/money. */
export const moneyRouter = Router({ mergeParams: true });
moneyRouter.use(requireSession);

moneyRouter.get("/", access(ROLES), async (req, res) => {
  const { id } = idParamsSchema.parse(req.params);
  emptyInputSchema.parse(req.query);
  res.json(await getProjectMoney(currentUser(res), id));
});
moneyRouter.post("/receipts", access(RECEIPT_ROLES), jsonBody, async (req, res) => {
  const { id } = idParamsSchema.parse(req.params);
  emptyInputSchema.parse(req.query);
  res.status(201).json(await recordReceipt(currentUser(res), id, req.body));
});
moneyRouter.post("/receipts/:receiptId/correct", access(RECEIPT_ROLES), jsonBody, async (req, res) => {
  const { id, receiptId } = receiptParams.parse(req.params);
  emptyInputSchema.parse(req.query);
  res.status(201).json(await correctReceipt(currentUser(res), id, receiptId, req.body));
});
moneyRouter.post("/expenses", access(EXPENSE_ROLES), jsonBody, async (req, res) => {
  const { id } = idParamsSchema.parse(req.params);
  emptyInputSchema.parse(req.query);
  res.status(201).json(await recordExpense(currentUser(res), id, req.body, auditMeta(req)));
});
moneyRouter.post("/expenses/:expenseId/checks", access(EXPENSE_CHECK_ROLES), jsonBody, async (req, res) => {
  const { id, expenseId } = expenseParams.parse(req.params);
  emptyInputSchema.parse(req.query);
  res.status(201).json(await createExpenseCheck(currentUser(res), id, expenseId, req.body, auditMeta(req)));
});

/** Mounted at /api/projects/:id/budget. */
export const budgetRouter = Router({ mergeParams: true });
budgetRouter.get("/", requireSession, access(ROLES), async (req, res) => {
  const { id } = idParamsSchema.parse(req.params);
  emptyInputSchema.parse(req.query);
  res.json(await getProjectBudget(id));
});

/** Mounted at /api/expense-checks. Admin and partnership: spending that still needs checking against its bill. */
export const financeRouter = Router();
financeRouter.use(requireSession);

financeRouter.get("/queue", async (req, res) => {
  const user = currentUser(res);
  assertHasRole(user, EXPENSE_CHECK_ROLES);
  emptyInputSchema.parse(req.params);
  const page = parsePage(req.query);
  const { items, page: info } = pageOf((await listExpenseQueue(user)).queue, page);
  res.json({ queue: items, page: info });
});
