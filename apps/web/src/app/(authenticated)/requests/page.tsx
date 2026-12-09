import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import {
  CHANGE_REQUEST_STATUSES, changeRequestWorkflowQuerySchema, type ChangeRequestWorkflowDto, type PageInfo, type ProjectListItem,
} from "@nirman/shared";
import { PageLoading } from "@/components/page-loading";
import { RequestForm } from "@/components/requests/request-form";
import { RequestsView, REQUEST_STATUS_LABELS } from "@/components/requests/requests-view";
import { buttonVariants } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";
import { WorkflowState } from "@/components/workflow/state";
import { loadWorkflow } from "@/components/workflow/load";
import { apiGet } from "@/lib/api-server";
import { requireServerSession } from "@/lib/session";

type Search = { status?: string; projectId?: string; cursor?: string };

function listHref(query: Search) {
  const params = new URLSearchParams();
  if (query.projectId) params.set("projectId", query.projectId);
  if (query.status) params.set("status", query.status);
  if (query.cursor) params.set("cursor", query.cursor);
  return params.toString() ? `/requests?${params}` : "/requests";
}

async function RequestResults({ query, canRaise }: { query: Search; canRaise: boolean }) {
  const [result, projectList] = await Promise.all([
    loadWorkflow(apiGet<{ items: ChangeRequestWorkflowDto[]; page?: PageInfo }>(`/api${listHref(query)}`)),
    canRaise ? loadWorkflow(apiGet<{ projects: ProjectListItem[] }>("/api/projects?limit=100")) : null,
  ]);
  const next = result.state === "ready" ? result.data.page?.nextCursor : null;
  const projects = projectList?.state === "ready" ? projectList.data.projects : [];

  return <div className="grid min-w-0 items-start gap-4 text-nirmaan-blue xl:grid-cols-[1fr_minmax(18rem,24rem)]">
    <div className="min-w-0 space-y-4">
      <nav aria-label="Filter requests by status" className="flex flex-wrap gap-2">
        {[undefined, ...CHANGE_REQUEST_STATUSES].map((status) => <Link key={status ?? "all"}
          href={listHref({ projectId: query.projectId, status })}
          aria-current={status === query.status ? "page" : undefined}
          className={buttonVariants({ variant: status === query.status ? "default" : "outline", size: "sm" })}>
          {status ? REQUEST_STATUS_LABELS[status] : "All statuses"}
        </Link>)}
        {query.projectId ? <Link className={buttonVariants({ variant: "link" })} href={listHref({ status: query.status })}>Show all projects</Link> : null}
      </nav>
      {result.state === "ready" && result.data.items.length ? <RequestsView requests={result.data.items} /> :
        <WorkflowState state={result.state === "ready" ? "empty" : result.state} empty={query.status ? "No change requests match this status." : "No change requests yet."} error="Could not load change requests. Refresh to try again." />}
      <div className="flex flex-wrap gap-4">
        {query.cursor ? <Link className="text-sm underline" href={listHref({ ...query, cursor: undefined })}>Latest requests</Link> : null}
        {next ? <Link className="text-sm underline" href={listHref({ ...query, cursor: next })}>Older requests</Link> : null}
      </div>
    </div>
    {canRaise && projectList && result.state === "ready" ? (
      projectList.state === "ready" ? <RequestForm key={query.projectId} projects={projects} defaultProject={projects.some((project) => project.id === query.projectId) ? query.projectId : undefined} /> :
        <WorkflowState state={projectList.state} empty="No projects are available." error="Could not load projects for a new request." />
    ) : null}
  </div>;
}

export default async function RequestsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { user } = await requireServerSession();
  const canRaise = user.role === "partnership" || user.role === "ops";
  if (!canRaise && user.role !== "admin") redirect("/forbidden");
  const { status, projectId, cursor } = await searchParams;
  const query = changeRequestWorkflowQuerySchema.safeParse({ status, projectId, cursor });

  return <>
    <PageHeader title="Change requests" />
    <Suspense key={listHref(query.success ? query.data : {})} fallback={<PageLoading label="Loading change requests" />}>
      <RequestResults query={query.success ? query.data : {}} canRaise={canRaise} />
    </Suspense>
  </>;
}
