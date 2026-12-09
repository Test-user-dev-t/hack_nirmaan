import { EXPENSE_CHECK_ROLES, EXPENSE_ROLES, RECEIPT_ROLES } from "@nirman/shared";
import { pageOf, parsePage } from "@/lib/pagination";
import { Router } from "express";
import { currentUser, jsonBody, requireProjectAccess, requireRoles, requireSession } from "@/http/middleware";
import { auditMeta } from "@/lib/audit";
import { createExpenseCheck, listExpenseQueue } from "./checks";
import { correctReceipt, getProjectMoney, recordExpense, recordReceipt } from "./service";

const projectId = (params: object) => String((params as { id?: string }).id);

/** Mounted at /api/projects/:id/money. */
export const moneyRouter = Router({ mergeParams: true });
moneyRouter.use(requireSession, requireProjectAccess);

moneyRouter.get("/", async (req, res) => {
  res.json(await getProjectMoney(currentUser(res), projectId(req.params)));
});
moneyRouter.post("/receipts", requireRoles(RECEIPT_ROLES), jsonBody, async (req, res) => {
  res.status(201).json(await recordReceipt(currentUser(res), projectId(req.params), req.body));
});
moneyRouter.post("/receipts/:receiptId/correct", requireRoles(RECEIPT_ROLES), jsonBody, async (req, res) => {
  res.status(201).json(await correctReceipt(currentUser(res), projectId(req.params), String(req.params.receiptId), req.body));
});
moneyRouter.post("/expenses", requireRoles(EXPENSE_ROLES), jsonBody, async (req, res) => {
  res.status(201).json(await recordExpense(currentUser(res), projectId(req.params), req.body));
});
moneyRouter.post("/expenses/:expenseId/checks", requireRoles(EXPENSE_CHECK_ROLES), jsonBody, async (req, res) => {
  res
    .status(201)
    .json(await createExpenseCheck(currentUser(res), projectId(req.params), String(req.params.expenseId), req.body, auditMeta(req)));
});

/** Mounted at /api/expense-checks. Spending that still needs checking against its bill. */
export const financeRouter = Router();
financeRouter.use(requireSession);

financeRouter.get("/queue", async (req, res) => {
  const page = parsePage(req.query);
  const { items, page: info } = pageOf((await listExpenseQueue(currentUser(res))).queue, page);
  res.json({ queue: items, page: info });
});
