import type { SubmissionDetail, SubmissionListItem } from "@nirman/shared";
import { apiGet } from "@/lib/api-server";
import { compareValues, pickBaseline } from "./review-comparison";

export const submissionsPath = (projectId: string) => `/api/projects/${encodeURIComponent(projectId)}/submissions`;

export async function loadSubmission(projectId: string, submissionId: string): Promise<SubmissionDetail> {
  return (await apiGet<{ submission: SubmissionDetail }>(`${submissionsPath(projectId)}/${encodeURIComponent(submissionId)}`)).submission;
}

export async function loadComparison(projectId: string, submission: SubmissionDetail) {
  const { submissions } = await apiGet<{ submissions: SubmissionListItem[] }>(submissionsPath(projectId));
  const baselineItem = pickBaseline(submission, submissions);
  const baseline = baselineItem && submission.values.length ? await loadSubmission(projectId, baselineItem.id) : null;
  return { baseline, compared: compareValues(submission, baseline) };
}
