import { describe, expect, it } from "vitest";
import { ApiRequestError } from "@/lib/api-error";
import { actionError, loadWorkflow } from "./load";

describe("workflow API states", () => {
  it("returns successful data", async () => {
    const data = { items: [] };
    await expect(loadWorkflow(Promise.resolve(data))).resolves.toEqual({ state: "ready", data });
  });

  it.each([[401, "forbidden"], [403, "forbidden"], [404, "empty"], [500, "error"]])(
    "maps HTTP %i to %s", async (status, state) => {
      await expect(loadWorkflow(Promise.reject(new ApiRequestError(status, "internal_error", "API failed")))).resolves.toEqual({ state });
    },
  );

  it("shows field validation messages and keeps denied writes distinct", () => {
    expect(actionError(new ApiRequestError(400, "validation_failed", "Check the form.", { reason: "Enter a reason." }))).toBe("Check the form. Enter a reason.");
    expect(actionError(new ApiRequestError(403, "internal_error", "Unexpected response"))).toBe("You do not have permission for this action.");
  });
});
