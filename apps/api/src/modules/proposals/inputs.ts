import { z } from "zod";
import {
  ALLOWED_IMAGE_MIME_TYPES, idSchema, markProposalSentSchema, proposalExportQuerySchema,
  recordDonorDecisionSchema, readUrlQuerySchema, uploadUrlRequestSchema,
} from "@nirman/shared";

export const sendVersionSchema = markProposalSentSchema.extend({ versionId: idSchema });
export const decisionInputSchema = recordDonorDecisionSchema.extend({
  versionId: idSchema.optional(),
  evidenceBlobKey: readUrlQuerySchema.shape.blobName,
});
export const exportVersionQuerySchema = proposalExportQuerySchema.extend({ versionId: idSchema.optional() });
export const evidenceUploadSchema = uploadUrlRequestSchema.extend({
  contentType: z.enum(["application/pdf", ...ALLOWED_IMAGE_MIME_TYPES]),
}).strict();
