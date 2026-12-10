import { pageOf, parsePage } from "@/lib/pagination";
import { Router } from "express";
import { currentUser, jsonBody, requireProjectAccess, requireSession } from "@/http/middleware";
import { auditMeta } from "@/lib/audit";
import { issueBillUpload, readExpenseBill } from "./bills";
import { createExpenseCheck, listExpenseQueue } from "./checks";
import { correctReceipt, getProjectMoney, recordExpense, recordReceipt } from "./service";

const projectId = (params: object) => String((params as { id?: string }).id);

/** Mounted at /api/projects/:id/money. */
export const moneyRouter = Router({ mergeParams: true });
moneyRouter.use(requireSession, requireProjectAccess);

moneyRouter.get("/", async (req, res) => {
  res.json(await getProjectMoney(currentUser(res), projectId(req.params)));
});
moneyRouter.post("/receipts", jsonBody, async (req, res) => {
  res.status(201).json(await recordReceipt(currentUser(res), projectId(req.params), req.body));
});
moneyRouter.post("/receipts/:receiptId/correct", jsonBody, async (req, res) => {
  res.status(201).json(await correctReceipt(currentUser(res), projectId(req.params), String(req.params.receiptId), req.body));
});
moneyRouter.post("/expenses", jsonBody, async (req, res) => {
  res.status(201).json(await recordExpense(currentUser(res), projectId(req.params), req.body));
});
moneyRouter.post("/expenses/bill-upload", jsonBody, async (req, res) => {
  res.status(201).json(await issueBillUpload(currentUser(res), projectId(req.params), req.body));
});
moneyRouter.get("/expenses/:expenseId/bill", async (req, res) => {
  const { url } = await readExpenseBill(currentUser(res), projectId(req.params), String(req.params.expenseId));
  res.set("Cache-Control", "private, no-store").redirect(url);
});
moneyRouter.post("/expenses/:expenseId/checks", jsonBody, async (req, res) => {
  res
    .status(201)
    .json(await createExpenseCheck(currentUser(res), projectId(req.params), String(req.params.expenseId), req.body, auditMeta(req)));
});

/** Mounted at /api/expense-checks. Admin and partnership: spending that still needs checking against its bill. */
export const financeRouter = Router();
financeRouter.use(requireSession);

financeRouter.get("/queue", async (req, res) => {
  const page = parsePage(req.query);
  const { items, page: info } = pageOf((await listExpenseQueue(currentUser(res))).queue, page);
  res.json({ queue: items, page: info });
});
