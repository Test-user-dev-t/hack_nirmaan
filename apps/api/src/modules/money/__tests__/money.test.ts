import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { z } from "zod";
import { parseDateOnly, type Role } from "@nirman/shared";
import { prisma } from "@/lib/db";
import { AuthorizationError, type AuthenticatedUser } from "@/lib/permissions";
import { ProjectInputError } from "@/modules/projects/errors";
import { correctReceipt, getProjectMoney, loadMoneyTotals, recordExpense, recordReceipt } from "../service";

function user(id: string, role: Role): AuthenticatedUser {
  return { id, role, name: id, email: `${id}@nirman.org` };
}
const admin = user("mn-admin", "admin");
const partnership = user("mn-part", "partnership");
const ops = user("mn-ops", "ops");
const outsider = user("mn-out", "ops");
const P = "mn-project";
const receipt = { grantId: "mn-g1", amount: "250000.10", receivedOn: "2026-04-10", reference: "UTR 1" };
const expense = { category: "Training", description: "Trainer fees", amount: "1200.05", spentOn: "2026-04-15" };

async function truncateAll(): Promise<void> {
  await prisma.$executeRawUnsafe(`TRUNCATE TABLE "partner", "user" RESTART IDENTITY CASCADE`);
}

describe("funds and expenses (real Postgres)", () => {
  beforeEach(async () => {
    await truncateAll();
    await prisma.user.createMany({ data: [admin, partnership, ops, outsider].map((u) => ({ ...u, emailVerified: true })) });
    await prisma.partner.create({
      data: {
        name: "Sahyog",
        grants: {
          create: [
            { id: "mn-g1", title: "FY26", totalAmount: "1000000.00", startDate: parseDateOnly("2026-01-01") },
            { id: "mn-g2", title: "FY27", totalAmount: "500000.00", startDate: parseDateOnly("2026-01-01") },
            { id: "mn-g3", title: "Unlinked", totalAmount: "1.00", startDate: parseDateOnly("2026-01-01") },
          ],
        },
      },
    });
    await prisma.project.create({
      data: {
        id: P, code: "MN-1", name: "Money", startDate: parseDateOnly("2026-01-01"), endDate: parseDateOnly("2026-12-31"), createdById: admin.id,
        members: { create: [{ userId: partnership.id, role: "PARTNERSHIP_MANAGER" }, { userId: ops.id, role: "OPS_MANAGER" }] },
        funding: { create: [{ grantId: "mn-g1", amount: "600000.00" }, { grantId: "mn-g2", amount: "300000.00" }] },
      },
    });
  });

  afterAll(async () => {
    await truncateAll();
    await prisma.$disconnect();
  });

  it("computes received, spent and balance per project and per grant", async () => {
    await recordReceipt(partnership, P, receipt);
    await recordReceipt(admin, P, { ...receipt, grantId: "mn-g2", amount: "0.20" });
    await recordExpense(ops, P, expense);
    await recordExpense(ops, P, { ...expense, category: "Travel", amount: "99.95" });
    const money = await getProjectMoney(ops, P);
    expect(money).toMatchObject({ currency: "INR", received: "250000.30", spent: "1300.00", balance: "248700.30" });
    expect(money.grants).toEqual([
      { grantId: "mn-g1", title: "FY26", partnerName: "Sahyog", fundOrigin: "DOMESTIC", allocated: "600000.00", received: "250000.10", notYetReceived: "349999.90" },
      { grantId: "mn-g2", title: "FY27", partnerName: "Sahyog", fundOrigin: "DOMESTIC", allocated: "300000.00", received: "0.20", notYetReceived: "299999.80" },
    ]);
    expect(money.expenses.map((e) => e.category).sort()).toEqual(["Training", "Travel"]);
  });

  it("never updates or deletes a receipt or an expense", async () => {
    const r = await recordReceipt(partnership, P, receipt);
    const e = await recordExpense(ops, P, expense);
    await expect(prisma.fundReceipt.update({ where: { id: r.id }, data: { amount: "1" } })).rejects.toThrow(/append-only/);
    await expect(prisma.expenseEntry.update({ where: { id: e.id }, data: { amount: "1" } })).rejects.toThrow(/append-only/);
    await expect(prisma.fundReceipt.delete({ where: { id: r.id } })).rejects.toThrow(/append-only/);
    await expect(prisma.expenseEntry.delete({ where: { id: e.id } })).rejects.toThrow(/append-only/);
  });

  it("corrects an expense with a new row, once per version, and 0 cancels it", async () => {
    const first = await recordExpense(ops, P, expense);
    const second = await recordExpense(ops, P, { ...expense, amount: "1500", supersedesId: first.id });
    await expect(recordExpense(ops, P, { ...expense, amount: "1", supersedesId: first.id })).rejects.toThrow("already corrected");
    expect((await getProjectMoney(ops, P)).spent).toBe("1500.00");
    await recordExpense(admin, P, { ...expense, amount: "0", supersedesId: second.id });
    const money = await getProjectMoney(ops, P);
    expect(money.spent).toBe("0.00");
    expect(money.expenses.find((e) => e.id === first.id)?.supersededById).toBe(second.id);
    await expect(recordExpense(ops, P, { ...expense, amount: "0" })).rejects.toThrow(z.ZodError);
  });

  it("corrects a receipt with a reversal and a new row, and only once", async () => {
    const original = await recordReceipt(partnership, P, receipt);
    const fixed = await correctReceipt(partnership, P, original.id, { ...receipt, amount: "200000.00" });
    await expect(correctReceipt(partnership, P, original.id, { cancel: true })).rejects.toThrow("already corrected");
    await expect(correctReceipt(partnership, P, fixed.reversalId, { cancel: true })).rejects.toThrow("reversal cannot");
    let money = await getProjectMoney(ops, P);
    expect(money.received).toBe("200000.00");
    expect(money.receipts.find((r) => r.id === original.id)?.reversedById).toBe(fixed.reversalId);
    expect(money.receipts.find((r) => r.id === fixed.reversalId)).toMatchObject({ amount: "-250000.10", reversesId: original.id });
    await correctReceipt(admin, P, fixed.id ?? "", { cancel: true });
    money = await getProjectMoney(ops, P);
    expect(money.received).toBe("0.00");
    expect(await prisma.fundReceipt.count()).toBe(4);
  });

  it("checks roles, membership, the grant link and dates", async () => {
    await expect(recordReceipt(ops, P, receipt)).rejects.toThrow(AuthorizationError);
    await expect(recordExpense(partnership, P, expense)).rejects.toThrow(AuthorizationError);
    await expect(getProjectMoney(outsider, P)).rejects.toThrow(AuthorizationError);
    await expect(recordReceipt(partnership, P, { ...receipt, grantId: "mn-g3" })).rejects.toThrow("does not fund");
    await expect(recordExpense(ops, P, { ...expense, spentOn: "2099-01-01" })).rejects.toThrow(ProjectInputError);
    await expect(recordReceipt(partnership, P, { ...receipt, amount: "12.345" })).rejects.toThrow(z.ZodError);
  });

  it("gives report totals as of a date, with this period's spending", async () => {
    await recordReceipt(partnership, P, receipt);
    await recordReceipt(partnership, P, { ...receipt, receivedOn: "2026-06-01" });
    const first = await recordExpense(ops, P, expense);
    const second = await recordExpense(ops, P, { ...expense, spentOn: "2026-05-02", amount: "10" });
    await recordExpense(ops, P, { ...expense, spentOn: "2026-05-02", amount: "200" });
    await prisma.expenseCheck.createMany({
      data: [first, second].map(({ id }) => ({ expenseId: id, checkerId: partnership.id, decision: "VERIFIED" })),
    });
    const may = await loadMoneyTotals(P, parseDateOnly("2026-05-31"), parseDateOnly("2026-05-01"));
    expect(may).toMatchObject({ received: "250000.10", spent: "1210.05", spentInPeriod: "10.00", balance: "248790.05" });
    expect(may.byCategory).toEqual([{ category: "Training", inPeriod: "10.00", toDate: "1210.05" }]);
  });
});
