import { describe, expect, it } from "vitest";
import { reportQuestionStatus } from "../report-status";

describe("report question status", () => {
  it("has no open question before the first message", () => {
    expect(reportQuestionStatus()).toBe("none");
  });

  it("changes with the most recent turn in the conversation", () => {
    expect(reportQuestionStatus({ fromFunder: true })).toBe("awaiting_reply");
    expect(reportQuestionStatus({ fromFunder: false })).toBe("reply_available");
  });
});
