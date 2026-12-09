"use client";

import { useState } from "react";
import Link from "next/link";
import { CheckCircle2, Clock3, Inbox, XCircle } from "lucide-react";
import { formatAmount, formatDate, type ProjectListItem } from "@nirman/shared";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { SplitLayout } from "@/components/ui/split-layout";
import { REQUEST_STATUSES, type ChangeRequestDto } from "@/lib/api-types/requests";
import { RequestForm } from "./request-form";
import { REQUEST_KIND_LABELS } from "./request-form-data";

const STATUS = {
  PENDING: { label: "Pending", variant: "warning", Icon: Clock3 },
  APPROVED: { label: "Approved", variant: "success", Icon: CheckCircle2 },
  REJECTED: { label: "Rejected", variant: "danger", Icon: XCircle },
} as const;

function RequestRow({ request }: { request: ChangeRequestDto }) {
  const { Icon, label, variant } = STATUS[request.status];
  return (
    <li className="space-y-2 py-4 first:pt-0 last:pb-0">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0 break-words">
          <h3 className="text-sm font-semibold">{REQUEST_KIND_LABELS[request.kind]}</h3>
          <Link href={`/projects/${encodeURIComponent(request.projectId)}`} className="text-sm text-success underline-offset-4 hover:underline">
            {request.projectName}
          </Link>
        </div>
        <Badge variant={variant}><Icon aria-hidden="true" />{label}</Badge>
      </div>
      <p className="whitespace-pre-wrap break-words text-sm text-muted-foreground">{request.reason}</p>
      <dl className="flex flex-wrap gap-x-4 gap-y-1 break-words text-xs text-muted-foreground">
        <div><dt className="sr-only">Raised by</dt><dd>{request.raisedBy.name} · {formatDate(request.createdAt)}</dd></div>
        {request.neededBy ? <div className="flex gap-1"><dt>Needed by</dt><dd>{formatDate(request.neededBy)}</dd></div> : null}
        {request.amount != null ? (
          <div className="flex gap-1"><dt>Amount</dt><dd className="tabular-nums">{formatAmount(request.amount)}</dd></div>
        ) : null}
      </dl>
      {request.decision ? (
        <div className="space-y-1 rounded-lg border border-border bg-muted p-3 text-sm">
          <p className="break-words font-medium">{label} by {request.decision.by.name} · {formatDate(request.decision.at)}</p>
          {request.decision.note ? <p className="whitespace-pre-wrap break-words text-muted-foreground">{request.decision.note}</p> : null}
        </div>
      ) : null}
    </li>
  );
}

export function RequestsView({ initialRequests, projects }: { initialRequests: ChangeRequestDto[]; projects: ProjectListItem[] }) {
  const [created, setCreated] = useState<ChangeRequestDto[]>([]);
  const [filter, setFilter] = useState("");
  const requests = [...created.filter(({ id }) => !initialRequests.some((request) => request.id === id)), ...initialRequests];
  const visible = requests.filter((request) => !filter || request.status === filter);

  return (
    <SplitLayout
      jumpLabel={projects.length ? "New request" : undefined}
      aside={<RequestForm projects={projects} onCreated={(request) => {
        setCreated((current) => [request, ...current]);
        setFilter("");
      }} />}
    >
      <Card className="border-border shadow-none">
        <CardHeader
          actions={requests.length > 0 ? (
            <div className="flex items-center gap-2">
              <Label htmlFor="request-status-filter">Status</Label>
              <NativeSelect id="request-status-filter" value={filter} onChange={(event) => setFilter(event.target.value)}>
                <option value="">All statuses</option>
                {REQUEST_STATUSES.map((option) => <option key={option} value={option}>{STATUS[option].label}</option>)}
              </NativeSelect>
            </div>
          ) : null}
        >
          <CardTitle>Project requests</CardTitle>
        </CardHeader>
        <CardContent>
          {visible.length ? (
            <ul className="divide-y divide-border">{visible.map((request) => <RequestRow key={request.id} request={request} />)}</ul>
          ) : (
            <EmptyState icon={Inbox} title={filter ? "No requests match this status" : "No requests yet"} />
          )}
        </CardContent>
      </Card>
    </SplitLayout>
  );
}
