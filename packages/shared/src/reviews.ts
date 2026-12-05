import { z } from "zod";
import { REVIEW_DECISIONS } from "./enums";
import { idSchema } from "./projects";

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Must be ${max} characters or fewer.`)
    .nullish()
    .transform((value) => value || null);

export const reviewSchema = z
  .object({
    decision: z.enum(REVIEW_DECISIONS, "Choose approve or request changes."),
    comment: optionalText(2000),
  })
  .refine((data) => data.decision === "APPROVED" || data.comment, {
    path: ["comment"],
    message: "Say what needs to change.",
  });

const targetId = idSchema.nullish().transform((value) => value || null);

/** A comment is about exactly one submission, milestone or activity. */
export const commentSchema = z
  .object({
    body: z
      .string("Write a comment.")
      .trim()
      .min(1, "Write a comment.")
      .max(2000, "Must be 2000 characters or fewer."),
    isBlocker: z.boolean().default(false),
    submissionId: targetId,
    milestoneId: targetId,
    activityId: targetId,
  })
  .refine(
    (data) => [data.submissionId, data.milestoneId, data.activityId].filter(Boolean).length === 1,
    { path: ["target"], message: "Choose exactly one thing to comment on." }
  );

export type CommentTargetKind = "submission" | "milestone" | "activity";
