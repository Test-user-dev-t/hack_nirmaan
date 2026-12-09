import Link from "next/link";
import {
  ACTIVITY_STATE_LABELS,
  OPERATIONAL_STAFF_ROLES,
  REVIEWER_ROLES,
  SUBMITTER_ROLES,
  formatDate,
  hasRole,
  type CommentsResponse,
  type ProjectDetail,
  type ReportListItem,
  type ReviewQueueItem,
} from "@nirman/shared";
import { EvidenceGallery } from "@/components/submissions/evidence-gallery";
import { ClarificationForm } from "@/components/reviews/clarification-form";
import { KpiComparison } from "@/components/reviews/review-detail";
import { loadComparison, loadSubmission } from "@/components/reviews/review-data";
import { CommentsPanel } from "@/components/reviews/comments-panel";
import { ReviewForm } from "@/components/reviews/review-form";
import { StateBadge } from "@/components/submissions/state-badge";
import { VerificationTrail } from "@/components/submissions/verification-trail";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { Alert } from "@/components/ui/alert";
import { handleAccessError } from "@/lib/access";
import { apiGet } from "@/lib/api-server";
import { requireServerSession } from "@/lib/session";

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
  const reviewer = hasRole(user, REVIEWER_ROLES);
  const [item, comments, project, reports, reviewQueue] = await Promise.all([
    loadSubmission(id, submissionId),
    apiGet<CommentsResponse>(
      `/api/projects/${encodeURIComponent(id)}/comments?submissionId=${encodeURIComponent(submissionId)}`
    ),
    apiGet<{ project: ProjectDetail }>(`/api/projects/${encodeURIComponent(id)}`).then((r) => r.project),
    // Some roles cannot list reports; the trail then stops at "counted in project progress".
    apiGet<{ reports: ReportListItem[] }>(`/api/projects/${encodeURIComponent(id)}/reports`)
      .then((r) => r.reports)
      .catch(() => null),
    reviewer ? apiGet<{ queue: ReviewQueueItem[] }>("/api/reviews/queue") : null,
  ]).catch(handleAccessError);
  const comparison = reviewer ? await loadComparison(id, item).catch(handleAccessError) : null;
  const canReview = reviewer && !item.supersededById && (
    item.reviews.length > 0 || reviewQueue?.queue.some((entry) => entry.submissionId === item.id)
  );
  const latest = item.reviews[0];
  const history = `/projects/${id}?tab=progress`;
  const link = (target: string) => `/projects/${id}/submissions/${target}`;

  return (
    <>
        <PageHeader
          crumbs={[{ label: "Projects", href: "/projects" }, { label: project.code, href: `/projects/${id}` }, { label: "Submission history", href: `/projects/${id}/submissions` }, { label: "Update" }]}
          title={`${formatDate(item.periodStart)} to ${formatDate(item.periodEnd)}`}
          meta={<StateBadge state={item.state} />}
          description={
            <span className="space-y-1">
              <span className="block">{item.submittedByName}, sent {formatDate(item.submittedAt)}</span>
              {item.supersedesId ? (
                <span className="block">
                  This corrects an <Link href={link(item.supersedesId)} className="text-indigo-700 underline">earlier submission</Link>.
                </span>
              ) : null}
              {item.supersededById ? (
                <span className="block text-indigo-900">
                  This was corrected by a <Link href={link(item.supersededById)} className="underline">newer submission</Link>.
                </span>
              ) : null}
            </span>
          }
          actions={
            <>
              {!item.supersededById && hasRole(user, SUBMITTER_ROLES) ? (
                <Link href={`${history}&corrects=${item.id}#submit`} className={buttonVariants({ variant: "outline" })}>
                  Correct this submission
                </Link>
              ) : null}
            </>
          }
        />

        {item.state === "changes_requested" && latest ? (
          <Alert role="status" variant="warning" title={`Changes requested by ${latest.reviewerName}`}>
            <p className="whitespace-pre-wrap">{latest.comment}</p>
            {item.supersededById ? null : <p>Use &ldquo;Correct this submission&rdquo; to send a corrected version.</p>}
          </Alert>
        ) : null}

        <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-6 lg:grid-cols-[minmax(0,1fr)_400px]">
        <div className="min-w-0 space-y-6">
        {comparison ? <KpiComparison {...comparison} /> : (
        <Section title="KPI values">
          {item.values.length === 0 ? <p className="text-slate-500">No values in this submission.</p> : (
            <ul className="divide-y divide-slate-100">
              {item.values.map((row) => (
                <li key={`${row.kpiName}|${row.siteName}`} className="flex flex-wrap justify-between gap-2 py-2.5">
                  <span className="text-slate-700">{row.kpiName}{row.siteName ? <span className="text-slate-500">, {row.siteName}</span> : ""}</span>
                  <span className="font-semibold tabular-nums text-slate-900">{row.value} {row.unit}</span>
                </li>
              ))}
            </ul>
          )}
        </Section>

        )}

        <Section title="Activity status">
          {item.activities.length === 0 ? <p className="text-slate-500">No activity updates.</p> : (
            <ul className="divide-y divide-slate-100">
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
          <p className="whitespace-pre-wrap break-words">{item.notes ?? <span className="text-slate-500">No notes.</span>}</p>
        </Section>

        <div id="evidence">
          <Section title={`Supporting evidence (${item.evidence.length})`}>
            <EvidenceGallery submissions={[item]} />
          </Section>
        </div>
        </div>
        <div className="min-w-0 space-y-6">
        <Section title="Verification trail">
          <VerificationTrail projectId={id} item={item} reports={reports} />
        </Section>
        <Section title="Review">
          {item.reviews.length === 0 ? <p className="text-slate-500">Not reviewed yet.</p> : (
            <ol className="space-y-2">
              {item.reviews.map((review, index) => (
                <li key={review.id} className={index === 0 ? "rounded-lg border border-slate-200 bg-slate-50/70 p-3" : "rounded-lg border border-dashed border-slate-200 p-3 text-slate-500"}>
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
          {canReview ? (
            <div className="mt-4 border-t border-slate-200 pt-4">
              <h3 className="mb-3 font-semibold">{item.reviews.length ? "Change the decision" : "Your decision"}</h3>
              <ReviewForm submissionId={item.id} />
              {item.reviews.length === 0 ? (
                <details className="mt-4 rounded-lg border border-slate-200 p-3">
                  <summary className="cursor-pointer font-medium text-indigo-900">Request clarification</summary>
                  <div className="pt-3"><ClarificationForm projectId={id} submissionId={item.id} /></div>
                </details>
              ) : null}
            </div>
          ) : null}
        </Section>

        <Section title="Comments">
          <CommentsPanel projectId={id} data={comments} canComment={hasRole(user, OPERATIONAL_STAFF_ROLES)} />
        </Section>
        </div>
        </div>
    </>
  );
}
