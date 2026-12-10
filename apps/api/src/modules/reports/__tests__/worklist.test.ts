import type { ReportDueRow } from "@nirman/shared";
import { expect, it } from "vitest";
import { reportWorkGroup } from "../worklist";

const due: ReportDueRow = {
  id: "deadline", projectId: "project", grantId: null, kind: "PROGRESS", kindLabel: "Progress report",
  periodStart: "2026-05-01", periodEnd: "2026-05-31", dueOn: "2026-06-08",
  status: "due_soon", daysUntilDue: 0, metBy: null, cancelledAt: null, cancelReason: null,
};

it("handles deadline boundaries and keeps a generated version actionable through the issue step", () => {
  expect(reportWorkGroup({ ...due, daysUntilDue: -1 }, false)).toBe("overdue");
  expect(reportWorkGroup(due, false)).toBe("dueSoon");
  expect(reportWorkGroup({ ...due, daysUntilDue: 7 }, false)).toBe("dueSoon");
  expect(reportWorkGroup({ ...due, daysUntilDue: 8 }, false)).toBe("upcoming");
  expect(reportWorkGroup({ ...due, daysUntilDue: -1 }, true)).toBe("ready");
  expect(reportWorkGroup({ ...due, status: "met" }, true)).toBe("closed");
  expect(reportWorkGroup({ ...due, status: "cancelled" }, true)).toBe("closed");
});
