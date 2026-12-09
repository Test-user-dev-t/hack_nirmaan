import { describe, expect, it } from "vitest";
import { parseDateOnly as date } from "../dates";
import { computeLineItemRag, computeProjectRag, portfolioRagQuerySchema, type RagStatus } from "../portfolio-rag";

const base: Parameters<typeof computeLineItemRag>[0] = {
  today: date("2026-12-16"),
  startDate: date("2026-12-01"),
  endDate: date("2027-01-10"),
  latestUpdateDate: date("2026-12-10"),
  createdDate: date("2026-11-01"),
  state: "IN_PROGRESS",
};

describe("line-item RAG", () => {
  it("is green with a recent update and an end date more than 14 days away", () => {
    expect(computeLineItemRag(base)).toEqual({ status: "GREEN", reasons: [] });
  });

  it("becomes amber exactly 14 days before the end date, including the due day", () => {
    for (const endDate of [date("2026-12-30"), base.today]) {
      expect(computeLineItemRag({ ...base, endDate })).toEqual({ status: "AMBER", reasons: ["Due within 14 days"] });
    }
    expect(computeLineItemRag({ ...base, endDate: date("2026-12-31") }).status).toBe("GREEN");
  });

  it("becomes amber exactly 14 days after the last update", () => {
    expect(computeLineItemRag({ ...base, latestUpdateDate: date("2026-12-02") })).toEqual({
      status: "AMBER",
      reasons: ["No update in 14 days"],
    });
    expect(computeLineItemRag({ ...base, latestUpdateDate: date("2026-12-03") }).status).toBe("GREEN");
  });

  it("starts the no-update clock at the scheduled start or creation", () => {
    expect(computeLineItemRag({ ...base, latestUpdateDate: null, startDate: date("2026-12-02") }).status).toBe("AMBER");
    expect(computeLineItemRag({ ...base, latestUpdateDate: null, startDate: null }).status).toBe("AMBER");
    expect(computeLineItemRag({
      ...base, latestUpdateDate: null, startDate: date("2026-12-17"), state: null,
    }).status).toBe("GREEN");
  });

  it("turns red once the start is missed without a started state", () => {
    for (const state of [null, "NOT_STARTED"] as const) {
      expect(computeLineItemRag({ ...base, state })).toEqual({ status: "RED", reasons: ["Didn't start on time"] });
      expect(computeLineItemRag({ ...base, state, startDate: base.today }).status).toBe("GREEN");
    }
    expect(computeLineItemRag({ ...base, state: "BLOCKED" }).status).toBe("GREEN");
  });

  it("turns red once the end passes and keeps both missed-deadline reasons when they apply", () => {
    const endDate = date("2026-12-15");
    expect(computeLineItemRag({ ...base, endDate, latestUpdateDate: null })).toEqual({
      status: "RED",
      reasons: ["Didn't end on time"],
    });
    expect(computeLineItemRag({ ...base, endDate, state: "NOT_STARTED" }).reasons).toEqual([
      "Didn't start on time", "Didn't end on time",
    ]);
  });

  it("keeps both amber reasons when a line item is due soon and stale", () => {
    expect(computeLineItemRag({
      ...base, endDate: base.today, latestUpdateDate: date("2026-12-02"),
    }).reasons).toEqual(["Due within 14 days", "No update in 14 days"]);
  });

  it("is completed regardless of dates and freshness", () => {
    expect(computeLineItemRag({ ...base, endDate: date("2026-12-03"), state: "COMPLETED", latestUpdateDate: null }))
      .toEqual({ status: "COMPLETED", reasons: [] });
  });

  it("is unknown when an open item has no end date and no risk signal", () => {
    expect(computeLineItemRag({ ...base, endDate: null })).toEqual({ status: "UNKNOWN", reasons: [] });
  });
});

describe("project RAG", () => {
  it.each<[RagStatus[], RagStatus]>([
    [[], "UNKNOWN"],
    [["COMPLETED", "COMPLETED"], "COMPLETED"],
    [["GREEN", "COMPLETED"], "GREEN"],
    [["GREEN", "UNKNOWN", "COMPLETED"], "UNKNOWN"],
    [["AMBER", "UNKNOWN", "GREEN", "COMPLETED"], "AMBER"],
    [["GREEN", "AMBER", "RED", "COMPLETED"], "RED"],
  ])("rolls up %j to %s", (statuses, expected) => {
    expect(computeProjectRag(statuses)).toBe(expected);
  });
});

describe("portfolio filters", () => {
  it("treats blank filters as absent", () => {
    expect(portfolioRagQuerySchema.parse({ vertical: "", donor: "  ", district: " Pine " }))
      .toEqual({ vertical: undefined, donor: undefined, district: "Pine" });
  });

  it("rejects duplicate, unknown and oversized filters", () => {
    expect(portfolioRagQuerySchema.safeParse({ donor: ["a", "b"] }).success).toBe(false);
    expect(portfolioRagQuerySchema.safeParse({ search: "a" }).success).toBe(false);
    expect(portfolioRagQuerySchema.safeParse({ district: "x".repeat(201) }).success).toBe(false);
  });
});
