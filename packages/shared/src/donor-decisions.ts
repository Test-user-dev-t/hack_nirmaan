import { z } from "zod";
import { dateField, requiredText } from "./projects";
import { readUrlQuerySchema } from "./storage";

export const DONOR_DECISION_SUBJECTS = ["PROPOSAL", "CHANGE_REQUEST"] as const;
export const DONOR_DECISION_OUTCOMES = ["APPROVED", "REJECTED"] as const;
export const donorDecisionSubjectSchema = z.enum(DONOR_DECISION_SUBJECTS);
export const donorDecisionOutcomeSchema = z.enum(DONOR_DECISION_OUTCOMES);

export type DonorDecisionSubject = z.infer<typeof donorDecisionSubjectSchema>;
export type DonorDecisionOutcome = z.infer<typeof donorDecisionOutcomeSchema>;

/** The route supplies the subject and the session supplies the recorder. */
export const recordDonorDecisionSchema = z.strictObject({
  outcome: donorDecisionOutcomeSchema,
  decidedOn: dateField("Decision date"),
  donorApproverName: requiredText("Donor approver name", 200),
  evidenceBlobKey: readUrlQuerySchema.shape.blobName.nullish(),
  note: requiredText("Note", 4000).nullish(),
});
export type RecordDonorDecisionInput = z.input<typeof recordDonorDecisionSchema>;

export interface DonorDecisionDto {
  id: string;
  subjectType: DonorDecisionSubject;
  subjectId: string;
  outcome: DonorDecisionOutcome;
  decidedOn: string;
  donorApproverName: string;
  recordedById: string;
  evidenceBlobKey: string | null;
  note: string | null;
  createdAt: string;
}
