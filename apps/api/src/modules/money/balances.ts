import { Prisma } from "@prisma/client";
import type { FundOrigin, GrantMoney } from "@nirman/shared";

const ZERO = new Prisma.Decimal(0);
const sum = (values: Prisma.Decimal.Value[]) => values.reduce<Prisma.Decimal>((total, v) => total.add(v), ZERO);

export interface FundingInput {
  grantId: string;
  title: string;
  partnerName: string;
  fundOrigin: FundOrigin;
  allocated: Prisma.Decimal.Value;
}

export interface ReceiptInput {
  grantId: string;
  /** Reversals are negative, so a plain sum is always right. */
  amount: Prisma.Decimal.Value;
}

export interface ExpenseInput {
  id: string;
  amount: Prisma.Decimal.Value;
  supersedesId: string | null;
  category: string;
}

/** Expenses that have not been replaced by a correction. */
export function currentExpenses<T extends { id: string; supersedesId: string | null }>(rows: readonly T[]): T[] {
  const replaced = new Set(rows.map((row) => row.supersedesId).filter(Boolean));
  return rows.filter((row) => !replaced.has(row.id));
}

/**
 * Received, spent and balance for a project, and allocated / received / still to come per grant.
 * Exact decimals throughout; rounded to 2 places only when written out.
 */
export function summarizeMoney(funding: readonly FundingInput[], receipts: readonly ReceiptInput[], expenses: readonly ExpenseInput[]) {
  const received = sum(receipts.map((r) => r.amount));
  const spent = sum(currentExpenses(expenses).map((e) => e.amount));
  const grants: GrantMoney[] = funding.map((f) => {
    const got = sum(receipts.filter((r) => r.grantId === f.grantId).map((r) => r.amount));
    return {
      grantId: f.grantId,
      title: f.title,
      partnerName: f.partnerName,
      fundOrigin: f.fundOrigin,
      allocated: new Prisma.Decimal(f.allocated).toFixed(2),
      received: got.toFixed(2),
      notYetReceived: new Prisma.Decimal(f.allocated).sub(got).toFixed(2),
    };
  });
  return {
    received: received.toFixed(2),
    spent: spent.toFixed(2),
    balance: received.sub(spent).toFixed(2),
    grants,
  };
}

/** Spending per category, for a period and to date. Categories with no spending are left out. */
export function spendingByCategory(
  toDate: readonly ExpenseInput[],
  inPeriodIds: ReadonlySet<string>
): { category: string; inPeriod: string; toDate: string }[] {
  const rows = new Map<string, { inPeriod: Prisma.Decimal; toDate: Prisma.Decimal }>();
  for (const expense of currentExpenses(toDate)) {
    const row = rows.get(expense.category) ?? { inPeriod: ZERO, toDate: ZERO };
    row.toDate = row.toDate.add(expense.amount);
    if (inPeriodIds.has(expense.id)) row.inPeriod = row.inPeriod.add(expense.amount);
    rows.set(expense.category, row);
  }
  return [...rows.entries()]
    .filter(([, row]) => !row.toDate.isZero())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([category, row]) => ({ category, inPeriod: row.inPeriod.toFixed(2), toDate: row.toDate.toFixed(2) }));
}
