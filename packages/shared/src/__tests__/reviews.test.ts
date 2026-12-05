import { describe, expect, it } from "vitest";
import { commentSchema, reviewSchema } from "../reviews";

describe("review and comment rules", () => {
  it("needs a comment only when requesting changes", () => {
    expect(reviewSchema.safeParse({ decision: "APPROVED" }).success).toBe(true);
    expect(reviewSchema.safeParse({ decision: "CHANGES_REQUESTED", comment: " " }).success).toBe(false);
    expect(reviewSchema.safeParse({ decision: "CHANGES_REQUESTED", comment: "Fix April" }).success).toBe(true);
  });

  it("needs exactly one target", () => {
    expect(commentSchema.safeParse({ body: "x" }).success).toBe(false);
    expect(commentSchema.safeParse({ body: "x", milestoneId: "m", activityId: "a" }).success).toBe(false);
    expect(commentSchema.parse({ body: "x", milestoneId: "m" })).toMatchObject({ isBlocker: false, activityId: null });
  });
});
