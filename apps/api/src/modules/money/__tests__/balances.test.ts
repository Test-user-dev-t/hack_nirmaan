import { describe, expect, it } from "vitest";
import { currentExpenses, spendingByCategory, summarizeMoney } from "../balances";
import { decodeExpense, encodeExpense, reversedReceiptId } from "../encoding";

const funding = [
  { grantId: "g1", title: "FY26", partnerName: "Sahyog", fundOrigin: "DOMESTIC" as const, allocated: "1000.00" },
  { grantId: "g2", title: "FY27", partnerName: "Asha", fundOrigin: "DOMESTIC" as const, allocated: "500.00" },
];

describe("money rules", () => {
  it("adds up exactly, with no floating point drift", () => {
    const receipts = [
      { grantId: "g1", amount: "0.10" },
      { grantId: "g1", amount: "0.20" },
      { grantId: "g2", amount: "999999999999.99" },
    ];
    const totals = summarizeMoney(funding, receipts, [{ id: "e", amount: "0.30", supersedesId: null, category: "Other" }]);
    expect(totals).toMatchObject({ received: "1000000000000.29", spent: "0.30", balance: "999999999999.99" });
    expect(totals.grants[0]).toMatchObject({ received: "0.30", notYetReceived: "999.70" });
  });

  it("nets a reversal against its receipt", () => {
    const totals = summarizeMoney(funding, [{ grantId: "g1", amount: "400" }, { grantId: "g1", amount: "-400" }, { grantId: "g1", amount: "350" }], []);
    expect(totals.grants[0]).toMatchObject({ received: "350.00", notYetReceived: "650.00" });
  });

  it("counts only the newest version of a corrected expense", () => {
    const rows = [
      { id: "a", amount: "100", supersedesId: null, category: "Travel" },
      { id: "b", amount: "120", supersedesId: "a", category: "Travel" },
      { id: "c", amount: "0", supersedesId: "b", category: "Travel" },
      { id: "d", amount: "50", supersedesId: null, category: "Staff" },
    ];
    expect(currentExpenses(rows).map((r) => r.id)).toEqual(["c", "d"]);
    expect(summarizeMoney([], [], rows)).toMatchObject({ spent: "50.00", balance: "-50.00" });
    expect(spendingByCategory(rows, new Set(["d"]))).toEqual([{ category: "Staff", inPeriod: "50.00", toDate: "50.00" }]);
  });

  it("stores the category and the reversal link in plain text", () => {
    expect(decodeExpense(encodeExpense("Training", "Trainer [fees]"))).toEqual({ category: "Training", description: "Trainer [fees]" });
    expect(decodeExpense("Old entry")).toEqual({ category: "Other", description: "Old entry" });
    expect(reversedReceiptId("Reversal of receipt abc")).toBe("abc");
    expect(reversedReceiptId("UTR 123")).toBeNull();
  });
});
