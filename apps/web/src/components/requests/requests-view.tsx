import Link from "next/link";
import { formatDate, type ChangeRequestStatus, type ChangeRequestWorkflowDto } from "@nirman/shared";
import { moneyLabel } from "@/components/partners/money";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { changeRequestHref } from "@/components/workflow/endpoints";
import { REQUEST_KIND_LABELS } from "./request-form-data";

export const REQUEST_STATUS_LABELS: Record<ChangeRequestStatus, string> = {
  PENDING: "Pending",
  FORWARDED_TO_DONOR: "Forwarded to donor",
  APPROVED: "Approved",
  REJECTED: "Rejected",
  WITHDRAWN: "Withdrawn",
};

export function RequestStatusChip({ status }: { status: ChangeRequestStatus }) {
  return <span className="rounded-full border border-nirmaan-blue bg-white px-2.5 py-0.5 text-xs font-semibold text-nirmaan-blue">
    {REQUEST_STATUS_LABELS[status]}
  </span>;
}

export function RequestSummary({ request }: { request: ChangeRequestWorkflowDto }) {
  return <>
    <p className="whitespace-pre-wrap break-words text-sm">{request.reason}</p>
    <dl className="flex flex-wrap gap-x-4 gap-y-1 break-words text-sm">
      <div><dt className="sr-only">Raised by</dt><dd>{request.raisedBy.name} · {formatDate(request.createdAt)}</dd></div>
      {request.neededBy ? <div className="flex gap-1"><dt>{request.kind === "TIMELINE_EXTENSION" ? "Proposed end date" : "Needed by"}</dt><dd>{formatDate(request.neededBy)}</dd></div> : null}
      {request.amount != null ? <div className="flex gap-1"><dt>Amount</dt><dd className="tabular-nums">{moneyLabel("INR", request.amount)}</dd></div> : null}
    </dl>
  </>;
}

export function RequestsView({ requests }: { requests: ChangeRequestWorkflowDto[] }) {
  return <ul className="grid gap-4">
    {requests.map((request) => <li key={request.id} className="min-w-0">
      <Card className="border-nirmaan-blue/20 text-nirmaan-blue">
        <CardHeader actions={<RequestStatusChip status={request.status} />}>
          <CardTitle className="break-words text-nirmaan-blue">
            <Link className="underline underline-offset-4" href={changeRequestHref(request.id, request.projectId)}>{REQUEST_KIND_LABELS[request.kind]} · {request.projectName}</Link>
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-2"><RequestSummary request={request} /></CardContent>
      </Card>
    </li>)}
  </ul>;
}
