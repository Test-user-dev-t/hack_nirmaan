import { describe, expect, it } from "vitest";
import { readRequestForm } from "./request-form-data";

function request(kind: string, amount?: string) {
  const form = new FormData();
  form.set("projectId", "saksham");
  form.set("kind", kind);
  form.set("reason", "  Replace six classroom projectors.  ");
  if (amount !== undefined) form.set("amount", amount);
  return form;
}

describe("change request payload", () => {
  it("preserves an extra-funds amount as a decimal string", () => {
    expect(readRequestForm(request("EXTRA_FUNDS", "25000.50"))).toMatchObject({
      success: true,
      data: { projectId: "saksham", kind: "EXTRA_FUNDS", amount: "25000.50", reason: "Replace six classroom projectors." },
    });
  });

  it.each([undefined, "0.00", "25,000"])("requires a positive amount, given %s", (amount) => {
    const result = readRequestForm(request("EXTRA_FUNDS", amount));
    expect(result.success).toBe(false);
    if (!result.success) expect(result.error.issues[0]?.path).toEqual(["amount"]);
  });

  it("omits unused amount and date fields from a resource request", () => {
    const result = readRequestForm(request("RESOURCE", "25000.50"));
    expect(result.success).toBe(true);
    expect(JSON.parse(JSON.stringify(result.data))).toEqual({
      projectId: "saksham", kind: "RESOURCE", reason: "Replace six classroom projectors.",
    });
  });
});

it("keeps the proposed end date in the API's date-only format", () => {
  const form = request("TIMELINE_EXTENSION");
  form.set("neededBy", "2026-12-28");
  form.set("activityId", "activity-1");
  expect(readRequestForm(form)).toMatchObject({
    success: true,
    data: { neededBy: "2026-12-28", activityId: "activity-1" },
  });
});
