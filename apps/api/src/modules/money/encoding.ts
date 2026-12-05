import type { ExpenseCategory } from "@nirman/shared";

/* expense_entry has no category column, and fund_receipt has no correction link. Until an
   expand-only migration adds them, both are kept in existing text columns in a fixed format. */

const CATEGORY = /^\[([^\]]+)\] ([\s\S]*)$/;
const REVERSAL = /^Reversal of receipt (\S+)$/;

export function encodeExpense(category: ExpenseCategory, description: string): string {
  return `[${category}] ${description}`;
}

export function decodeExpense(stored: string): { category: string; description: string } {
  const match = CATEGORY.exec(stored);
  return match ? { category: match[1] ?? "Other", description: match[2] ?? "" } : { category: "Other", description: stored };
}

export const reversalReference = (receiptId: string) => `Reversal of receipt ${receiptId}`;

export function reversedReceiptId(reference: string | null): string | null {
  return reference ? (REVERSAL.exec(reference)?.[1] ?? null) : null;
}
