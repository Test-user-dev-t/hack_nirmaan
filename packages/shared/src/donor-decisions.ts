import { z } from "zod";
import { idSchema, requiredText } from "./projects";
import { requestDecisionValueSchema } from "./requests";
import { blobKeySchema } from "./workflow-fields";

export const donorDecisionSubjectTypeSchema = z.enum(["PROPOSAL", "CHANGE_REQUEST"]);
export type DonorDecisionSubjectType = z.infer<typeof donorDecisionSubjectTypeSchema>;

export const recordDonorDecisionSchema = z.strictObject({
  decision: requestDecisionValueSchema,
  decidedOn: z.iso.date(),
  decidedByName: requiredText("Donor decision maker", 200),
  evidenceBlobKey: blobKeySchema,
  note: requiredText("Decision note", 2000).optional(),
});

export const recordProposalDonorDecisionSchema = recordDonorDecisionSchema.extend({
  versionId: idSchema,
});

export type RecordDonorDecisionInput = z.input<typeof recordDonorDecisionSchema>;

export interface DonorDecisionDto extends Omit<RecordDonorDecisionInput, "note"> {
  id: string;
  subjectType: DonorDecisionSubjectType;
  /** The proposal version ID or change request ID. */
  subjectId: string;
  recordedById: string;
  note: string | null;
  createdAt: string;
}
