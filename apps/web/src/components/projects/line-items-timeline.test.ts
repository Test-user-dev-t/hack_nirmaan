import { describe, expect, it } from "vitest";
import type { LineItemBudgetDto } from "@nirman/shared";
import { timelineRows } from "./line-items-timeline";

function item(startDate: string | null, dueDate: string | null): LineItemBudgetDto {
  return { activityId: "item", milestoneId: "milestone", title: "Line item", startDate, dueDate,
    budgetAmount: null, spentAmount: "0.00", status: "UNBUDGETED" };
}

describe("line items timeline", () => {
  it("shows single-day items and extends the range for activity outside the project dates", () => {
    const result = timelineRows("2026-12-02", "2026-12-05", [
      item("2026-12-01", "2026-12-01"), item("2026-12-02", "2026-12-05"),
    ]);
    expect(result.start).toBe("2026-12-01T00:00:00.000Z");
    expect(result.end).toBe("2026-12-05T00:00:00.000Z");
    expect(result.rows.map(({ columns }) => columns)).toEqual(["1 / 21", "21 / 101"]);
  });

  it("keeps undated records visible without assigning a bar", () => {
    const result = timelineRows("2026-12-01", "2026-12-05", [item(null, "2026-12-03")]);
    expect(result.rows).toEqual([{ item: item(null, "2026-12-03"), columns: null }]);
  });
});
