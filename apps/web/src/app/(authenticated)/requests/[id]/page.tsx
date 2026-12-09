import Link from "next/link";
import { redirect } from "next/navigation";
import { changeRequestParamsSchema, idSchema, formatDate, type ChangeRequestWorkflowDto, type ProjectDetail, type ProjectMemberDto } from "@nirman/shared";
import { loadChangeRequest } from "@/components/requests/request-detail-data";
import { RequestDecisionActions } from "@/components/requests/request-decision-actions";
import { REQUEST_KIND_LABELS } from "@/components/requests/request-form-data";
import { RequestStatusChip, RequestSummary } from "@/components/requests/requests-view";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { AttachmentLink } from "@/components/workflow/actions";
import { projectApi } from "@/components/workflow/endpoints";
import { loadWorkflow } from "@/components/workflow/load";
import { WorkflowState } from "@/components/workflow/state";
import { apiGet } from "@/lib/api-server";
import { requireServerSession } from "@/lib/session";

function RequestTimeline({ request, members }: { request: ChangeRequestWorkflowDto; members: ProjectMemberDto[] }) {
  const forwardedBy = members.find(({ userId }) => userId === request.forwardedById)?.name;
  return <Card className="text-nirmaan-blue">
    <CardHeader><CardTitle>Status timeline</CardTitle></CardHeader>
    <CardContent>
      <ol className="space-y-4 border-l-2 border-nirmaan-blue/30 pl-4 text-sm">
        <li>
          <p className="font-semibold">Pending</p>
          <p>{request.raisedBy.name} raised the request on {formatDate(request.createdAt)}.</p>
        </li>
        {request.forwardedAt ? <li>
          <p className="font-semibold">Forwarded to donor</p>
          <p>{forwardedBy ? `${forwardedBy} forwarded it on ` : "Forwarded on "}{formatDate(request.forwardedAt)}.</p>
        </li> : null}
        {request.donorDecisions?.map((decision) => {
          const recorder = members.find(({ userId }) => userId === decision.recordedById)?.name;
          return <li key={decision.id} className="space-y-1 break-words">
            <p className="font-semibold">{decision.decision === "APPROVED" ? "Approved by donor" : "Rejected by donor"}</p>
            <p>{decision.decidedByName} · {formatDate(decision.decidedOn)}</p>
            <p>Recorded {recorder ? `by ${recorder} ` : ""}on {formatDate(decision.createdAt)}</p>
            {decision.note ? <p className="whitespace-pre-wrap">{decision.note}</p> : null}
            <AttachmentLink blobKey={decision.evidenceBlobKey} />
          </li>;
        })}
        {request.legacyDecision ? <li className="space-y-1">
          <p className="font-semibold">Decision on file</p>
          <p>{request.legacyDecision.by.name} · {formatDate(request.legacyDecision.at)}</p>
          <p className="whitespace-pre-wrap break-words">{request.legacyDecision.note}</p>
        </li> : null}
        {request.status === "WITHDRAWN" ? <li className="font-semibold">Withdrawn</li> : null}
      </ol>
    </CardContent>
  </Card>;
}

export default async function ChangeRequestPage({ params, searchParams }: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ projectId?: string | string[] }>;
}) {
  const { user } = await requireServerSession();
  if (!["ops", "partnership", "admin"].includes(user.role)) redirect("/forbidden");
  const [path, query] = await Promise.all([params, searchParams]);
  const parsed = changeRequestParamsSchema.safeParse(path);
  const projectId = idSchema.safeParse(query.projectId);
  const result = parsed.success
    ? await loadChangeRequest(parsed.data.id, projectId.success ? projectId.data : undefined)
    : { state: "empty" } as const;
  const crumbs = [{ label: "Change requests", href: "/requests" }];

  if (result.state !== "ready") return <>
    <PageHeader title="Change request" crumbs={crumbs} />
    <WorkflowState state={result.state} empty="This change request is unavailable." error="Could not load the change request. Refresh to try again." />
  </>;

  const request = result.data;
  const base = projectApi(request.projectId);
  const [memberResult, projectResult] = await Promise.all([
    loadWorkflow(apiGet<{ members: ProjectMemberDto[] }>(`${base}/members`)),
    request.activityId ? loadWorkflow(apiGet<{ project: ProjectDetail }>(base)) : null,
  ]);
  const activity = projectResult?.state === "ready" ? projectResult.data.project.milestones.flatMap((milestone) => milestone.activities).find(({ id }) => id === request.activityId) : null;

  return <div className="min-w-0 space-y-4 text-nirmaan-blue">
    <PageHeader title={REQUEST_KIND_LABELS[request.kind]} crumbs={crumbs} meta={<RequestStatusChip status={request.status} />} />
    <Card className="text-nirmaan-blue">
      <CardHeader><CardTitle>
        <Link className="break-words underline underline-offset-4" href={`/projects/${encodeURIComponent(request.projectId)}`}>{request.projectName}</Link>
      </CardTitle></CardHeader>
      <CardContent className="space-y-2">
        {activity ? <p className="break-words text-sm font-semibold">Line item · {activity.title}</p> : null}
        <RequestSummary request={request} />
        {request.attachmentBlobKey ? <AttachmentLink blobKey={request.attachmentBlobKey} /> : null}
      </CardContent>
    </Card>
    <RequestTimeline request={request} members={memberResult.state === "ready" ? memberResult.data.members : []} />
    {user.role === "partnership" ? <RequestDecisionActions key={`${request.id}:${request.status}`} id={request.id} status={request.status} /> : null}
  </div>;
}
