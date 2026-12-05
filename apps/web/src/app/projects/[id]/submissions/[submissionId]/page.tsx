import Link from "next/link";
import { notFound } from "next/navigation";
import {
  ACTIVITY_STATE_LABELS,
  REVIEWER_ROLES,
  SUBMITTER_ROLES,
  formatDate,
  hasRole,
  type CommentsResponse,
  type SubmissionDetail,
} from "@nirman/shared";
import { AppHeader } from "@/components/app-header";
import { CommentsPanel } from "@/components/reviews/comments-panel";
import { ReviewForm } from "@/components/reviews/review-form";
import { StateBadge } from "@/components/submissions/state-badge";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ApiRequestError } from "@/lib/api-error";
import { apiGet } from "@/lib/api-server";
import { requireServerSession } from "@/lib/session";

async function loadSubmission(projectId: string, submissionId: string): Promise<SubmissionDetail> {
  const path = `/api/projects/${encodeURIComponent(projectId)}/submissions/${encodeURIComponent(submissionId)}`;
  try {
    return (await apiGet<{ submission: SubmissionDetail }>(path)).submission;
  } catch (error) {
    if (error instanceof ApiRequestError && [403, 404].includes(error.status)) notFound();
    throw error;
  }
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
      </CardHeader>
      <CardContent className="text-sm">{children}</CardContent>
    </Card>
  );
}

export default async function SubmissionPage({
  params,
}: {
  params: Promise<{ id: string; submissionId: string }>;
}) {
  const { user } = await requireServerSession();
  const { id, submissionId } = await params;
  const item = await loadSubmission(id, submissionId);
  const comments = await apiGet<CommentsResponse>(
    `/api/projects/${encodeURIComponent(id)}/comments?submissionId=${encodeURIComponent(item.id)}`
  );
  const latest = item.reviews[0];
  const history = `/projects/${id}?tab=progress`;
  const link = (target: string) => `/projects/${id}/submissions/${target}`;

  return (
    <div className="min-h-screen bg-slate-50">
      <AppHeader user={user} />
      <main className="mx-auto max-w-3xl space-y-4 px-4 py-8 sm:px-6">
        <Link href={history} className="text-sm text-teal-800 hover:underline">
          Back to submission history
        </Link>
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-2xl font-semibold">
              {formatDate(item.periodStart)} to {formatDate(item.periodEnd)}
            </h1>
            <StateBadge state={item.state} />
          </div>
          <p className="text-sm text-slate-600">
            {item.submittedByName}, sent {formatDate(item.submittedAt)}
          </p>
          {item.supersedesId ? (
            <p className="text-sm">
              This corrects an <Link href={link(item.supersedesId)} className="text-teal-800 underline">earlier submission</Link>.
            </p>
          ) : null}
          {item.supersededById ? (
            <p className="text-sm text-amber-800">
              This was corrected by a <Link href={link(item.supersededById)} className="underline">newer submission</Link>.
            </p>
          ) : hasRole(user, SUBMITTER_ROLES) ? (
            <Link href={`${history}&corrects=${item.id}#submit`} className={buttonVariants({ variant: "outline" })}>
              Correct this submission
            </Link>
          ) : null}
        </div>

        {item.state === "changes_requested" && latest ? (
          <div role="status" className="rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
            <p className="font-semibold">Changes requested by {latest.reviewerName}</p>
            <p className="whitespace-pre-wrap break-words">{latest.comment}</p>
            {item.supersededById ? null : <p>Use &ldquo;Correct this submission&rdquo; to send a corrected version.</p>}
          </div>
        ) : null}

        <Section title="KPI values">
          {item.values.length === 0 ? <p>No values in this submission.</p> : (
            <ul className="divide-y divide-slate-200">
              {item.values.map((row) => (
                <li key={`${row.kpiName}|${row.siteName}`} className="flex flex-wrap justify-between gap-2 py-2">
                  <span>{row.kpiName}{row.siteName ? `, ${row.siteName}` : ""}</span>
                  <span className="font-medium">{row.value} {row.unit}</span>
                </li>
              ))}
            </ul>
          )}
        </Section>

        <Section title="Activity status">
          {item.activities.length === 0 ? <p>No activity updates.</p> : (
            <ul className="divide-y divide-slate-200">
              {item.activities.map((row, index) => (
                <li key={index} className="py-2">
                  <p><span className="font-medium">{row.title}</span>: {ACTIVITY_STATE_LABELS[row.state]}</p>
                  {row.note ? <p className="break-words text-slate-600">{row.note}</p> : null}
                </li>
              ))}
            </ul>
          )}
        </Section>

        <Section title="Notes">
          <p className="whitespace-pre-wrap break-words">{item.notes ?? "No notes."}</p>
        </Section>

        <Section title="Photo evidence">
          {item.evidence.length === 0 ? <p>No photos.</p> : (
            <ul className="grid gap-4 sm:grid-cols-2">
              {item.evidence.map((photo) => (
                <li key={photo.id} className="overflow-hidden rounded-md border border-slate-200">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={photo.readUrl} alt={photo.fileName} className="h-48 w-full object-cover" />
                  <div className="p-2">
                    <p className="break-all font-medium">{photo.fileName}</p>
                    <p className="text-slate-600">
                      {photo.consentForReports ? "Consent given for reports" : "No consent for reports"}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Section>
        <Section title="Review">
          {item.reviews.length === 0 ? <p>Not reviewed yet.</p> : (
            <ol className="space-y-2">
              {item.reviews.map((review, index) => (
                <li key={review.id} className="rounded-md border border-slate-200 p-3">
                  <p className="font-medium">
                    {review.decision === "APPROVED" ? "Approved" : "Changes requested"}
                    {index === 0 ? " (current)" : " (earlier decision)"}
                  </p>
                  {review.comment ? <p className="whitespace-pre-wrap break-words">{review.comment}</p> : null}
                  <p className="text-xs text-slate-500">{review.reviewerName}, {formatDate(review.decidedAt)}</p>
                </li>
              ))}
            </ol>
          )}
          {hasRole(user, REVIEWER_ROLES) && !item.supersededById ? (
            <div className="mt-4 border-t border-slate-200 pt-4">
              <h3 className="mb-3 font-semibold">{item.reviews.length ? "Change the decision" : "Your decision"}</h3>
              <ReviewForm submissionId={item.id} />
            </div>
          ) : null}
        </Section>

        <Section title="Comments">
          <CommentsPanel projectId={id} data={comments} />
        </Section>
      </main>
    </div>
  );
}
