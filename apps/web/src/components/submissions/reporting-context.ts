import type { Baseline, SubmissionFormContext } from "@nirman/shared";

export type ReportingFormContext = SubmissionFormContext & { latestApprovedValues: Baseline[] };
