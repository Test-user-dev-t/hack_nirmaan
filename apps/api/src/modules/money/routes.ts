import { Router } from "express";
import { currentUser, jsonBody, requireProjectAccess, requireSession } from "@/http/middleware";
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
