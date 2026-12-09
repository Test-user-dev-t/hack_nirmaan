import type { SubmissionDetail } from "@nirman/shared";

type Evidence = SubmissionDetail["evidence"][number];
type EvidenceStatus = "eligible" | "internal" | "pending" | "checkPreview" | "excluded";

export function evidenceStatus(
  submission: Pick<SubmissionDetail, "state" | "supersededById">,
  photo: Pick<Evidence, "consentForReports">,
): EvidenceStatus {
  if (!photo.consentForReports) return "internal";
  if (submission.state === "changes_requested") return "excluded";
  if (submission.supersededById) return submission.state === "approved" ? "checkPreview" : "excluded";
  return submission.state === "approved" ? "eligible" : "pending";
}
