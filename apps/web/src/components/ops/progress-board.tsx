import Link from "next/link";
import { CalendarClock, ChartNoAxesColumn, ClipboardCheck, ClipboardList, FolderOpen, RotateCcw, TriangleAlert, Upload } from "lucide-react";
import { formatDate, type CheckQueueItem, type DashboardSummary, type ProjectListItem, type SubmissionListItem } from "@nirman/shared";
import { activitySeries, reviewCounts, weekChange } from "@/components/charts/activity-data";
import { dashboardDivide, dashboardLink, dashboardMuted, dashboardOutline, dashboardPrimary, dashboardScope, DashboardEmpty, DashboardPanel, DashboardStatus, DetailsLink, MetricTile } from "@/components/charts/dashboard-ui";
import { ProjectHealthChip } from "@/components/charts/health-distribution";
import { ReviewPipeline } from "@/components/charts/review-pipeline";
import { taskStages, TaskSummary } from "@/components/charts/task-summary";
import { buttonVariants } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";
import { cn } from "@/lib/utils";
import { apiGet } from "@/lib/api-server";
import { LoadProblem } from "./load-problem";
import { progressHref, returnedUpdates, summarizeAssignedTasks, type TaskDto } from "./ops-data";
import { loadOperationsData } from "./server-data";

export async function ProgressBoard({ name }: { name: string }) {
  const [projects, queue, tasks, calendar] = await Promise.all([
    loadOperationsData(apiGet<{ projects: ProjectListItem[] }>("/api/projects"), "Could not load your projects. Reload the page to try again."),
    loadOperationsData(apiGet<{ queue: CheckQueueItem[] }>("/api/checks/queue"), "Could not load the first-check queue. Reload the page to try again."),
    loadOperationsData(apiGet<{ items: TaskDto[] }>("/api/tasks?scope=assigned"), "Assigned tasks are unavailable. Reload the page to try again."),
    loadOperationsData(apiGet<DashboardSummary>("/api/dashboard/summary"), "Could not load the current reporting date."),
  ]);
  const histories = await Promise.all((projects.data?.projects ?? []).map(async (project) => ({
    project,
    ...await loadOperationsData(
      apiGet<{ submissions: SubmissionListItem[] }>(`/api/projects/${encodeURIComponent(project.id)}/submissions`),
      "Could not load returned updates."
    ),
  })));
  const returned = histories
    .flatMap(({ project, data }) => returnedUpdates(project, data?.submissions ?? []))
    .sort((a, b) => b.submission.submittedAt.localeCompare(a.submission.submittedAt));
  const incompleteHistory = Boolean(projects.problem) || histories.some(({ problem }) => problem);
  const today = calendar.data?.today;
  const assignments = tasks.data && today ? summarizeAssignedTasks(tasks.data.items, today) : undefined;
  const checks = queue.data?.queue;
  const history = histories.flatMap(({ data }) => data?.submissions ?? []);
  const updates = !incompleteHistory && today
    ? activitySeries(history.map(({ submittedAt }) => submittedAt), today, process.env.APP_TIME_ZONE || "Asia/Kolkata")
    : null;
  const projectHealth = new Map(calendar.data?.projects.map(({ id, status }) => [id, status]));

  return (
    <div className={cn(dashboardScope, "space-y-5 bg-[var(--dashboard-bg)] p-0.5")}>
      <PageHeader
        title={<span className="text-[var(--dashboard-ink)]">Operations workspace</span>}
        description={<span className={dashboardMuted}>Hello, {name.split(" ")[0]}</span>}
        actions={
          <>
            <Link href="/field-requests" className={cn(buttonVariants({ variant: "outline" }), dashboardOutline)}>Field account requests</Link>
            <Link href={progressHref({ submit: "1" })} className={cn(buttonVariants(), dashboardPrimary)}>
              <Upload aria-hidden="true" /> Upload progress to Partnership
            </Link>
          </>
        }
      />
      <section aria-label="Workload summary" className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
        <MetricTile label="Assigned projects" value={projects.data?.projects.length ?? "–"} icon={FolderOpen} href="#assigned-projects" />
        <MetricTile label="Tasks due today" value={assignments?.dueToday ?? "–"} icon={CalendarClock} href="#priority-tasks" />
        <MetricTile label="Tasks overdue" value={assignments?.overdue ?? "–"} icon={TriangleAlert} href="#priority-tasks" />
        <MetricTile label="Updates requiring correction" value={incompleteHistory ? "–" : returned.length} icon={RotateCcw} href="#returned-updates" />
        <MetricTile label="Awaiting first check" value={checks?.length ?? "–"} icon={ClipboardCheck} href="#first-check" />
        <MetricTile label="Updates in 7 days" value={updates?.current ?? "–"} icon={ChartNoAxesColumn} href="#operations-pipeline"
          detail={updates ? weekChange(updates.delta) : undefined}
          series={updates?.hasActivity ? { name: "Updates submitted per day over the last 14 days", points: updates.points } : undefined} />
      </section>
      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]">
        <div className="min-w-0 space-y-6">
          <DashboardPanel id="priority-tasks" title="Priority tasks" action={<DetailsLink href="/tasks">All tasks</DetailsLink>}>
            {assignments && today ? (
              assignments.open.length ? (
                <ul className={dashboardDivide}>
                  {assignments.open.slice(0, 5).map((task) => (
                    <li key={task.id} className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0">
                      <div className="min-w-0 flex-1 basis-48 space-y-1">
                        <p className="break-words text-sm font-semibold">{task.title}</p>
                        <p className={cn(dashboardMuted, "break-words text-sm")}>{task.projectName}</p>
                        <div className="flex flex-wrap gap-2">
                          <DashboardStatus icon={taskStages[task.status].icon} tone={taskStages[task.status].tone}>{taskStages[task.status].label}</DashboardStatus>
                          <DashboardStatus icon={CalendarClock} tone={task.dueDate < today ? 3 : task.dueDate === today ? 2 : 4}>
                            {task.dueDate < today ? `Overdue · ${formatDate(task.dueDate)}` : task.dueDate === today ? "Due today" : `Due ${formatDate(task.dueDate)}`}
                          </DashboardStatus>
                          {task.priority === "HIGH" ? <DashboardStatus icon={TriangleAlert} tone={2}>High priority</DashboardStatus> : null}
                        </div>
                      </div>
                      <Link
                        href={progressHref({ taskId: task.id })}
                        aria-label={`Upload progress for ${task.title}`}
                        className={cn(buttonVariants({ variant: "outline", size: "sm" }), dashboardOutline)}
                      >
                        Upload progress
                      </Link>
                    </li>
                  ))}
                </ul>
              ) : <DashboardEmpty icon={ClipboardList}>No open tasks</DashboardEmpty>
            ) : <LoadProblem problem={tasks.problem ?? calendar.problem ?? "Could not load your tasks."} />}
          </DashboardPanel>

          <DashboardPanel id="first-check" title="First-check queue">
            {checks ? (
              checks.length ? (
                <ul className={dashboardDivide}>
                  {checks.map((check) => (
                    <li key={check.submissionId} className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0">
                      <div className="min-w-0 flex-1 basis-48 space-y-1">
                        <p className="break-words text-sm font-semibold">{check.projectName}{check.siteName ? ` · ${check.siteName}` : ""}</p>
                        <p className={cn(dashboardMuted, "break-words text-sm")}>{check.submittedByName} · {formatDate(check.periodStart)} to {formatDate(check.periodEnd)}</p>
                        {check.isCorrection ? <DashboardStatus icon={RotateCcw} tone={4}>Revised update</DashboardStatus> : null}
                      </div>
                      <Link
                        href={progressHref({ projectId: check.projectId, check: check.submissionId })}
                        aria-label={`Check update from ${check.submittedByName} for ${check.projectName}, ${formatDate(check.periodEnd)}`}
                        className={cn(buttonVariants({ variant: "outline", size: "sm" }), dashboardOutline)}
                      >
                        Check update
                      </Link>
                    </li>
                  ))}
                </ul>
              ) : <DashboardEmpty icon={ClipboardCheck}>No field updates waiting</DashboardEmpty>
            ) : <LoadProblem problem={queue.problem ?? "Could not load the first-check queue."} />}
          </DashboardPanel>
        </div>

        <div className="min-w-0 space-y-6">
          <DashboardPanel id="returned-updates" title="Updates requiring correction">
            <div className="space-y-3">
              {incompleteHistory ? <LoadProblem problem="Some returned updates could not be loaded. Reload the page to try again." /> : null}
              {returned.length ? (
                <ul className={dashboardDivide}>
                  {returned.map(({ project, submission }) => (
                    <li key={submission.id} className="space-y-2 py-3 first:pt-0 last:pb-0">
                      <p className="break-words text-sm font-semibold">{project.name}</p>
                      <p className={cn(dashboardMuted, "break-words text-sm")}>{submission.submittedByName} · {formatDate(submission.periodStart)} to {formatDate(submission.periodEnd)}</p>
                      <Link
                        href={progressHref({ projectId: project.id, corrects: submission.id })}
                        aria-label={`View returned update from ${submission.submittedByName} for ${project.name}, ${formatDate(submission.periodEnd)}`}
                        className={cn(buttonVariants({ variant: "outline", size: "sm" }), dashboardOutline)}
                      >
                        View returned update
                      </Link>
                    </li>
                  ))}
                </ul>
              ) : !incompleteHistory ? <DashboardEmpty icon={RotateCcw}>No updates to correct</DashboardEmpty> : null}
            </div>
          </DashboardPanel>
          <DashboardPanel id="assigned-projects" title="My assigned projects">
            {projects.data ? (
              projects.data.projects.length ? (
                <ul className={dashboardDivide}>
                  {projects.data.projects.map((project) => {
                    const status = projectHealth.get(project.id);
                    return (
                      <li key={project.id} className="flex flex-wrap items-center justify-between gap-2 py-3 first:pt-0 last:pb-0">
                        <div className="min-w-0">
                          <Link href={`/projects/${encodeURIComponent(project.id)}?tab=progress`} className={cn(dashboardLink, "text-sm")}>
                            {project.name}
                          </Link>
                          <p className={cn(dashboardMuted, "break-words text-sm")}>{[project.code, ...project.partners].join(" · ")}</p>
                        </div>
                        {status ? <ProjectHealthChip status={status} /> : null}
                      </li>
                    );
                  })}
                </ul>
              ) : <DashboardEmpty icon={FolderOpen}>No assigned projects</DashboardEmpty>
            ) : <LoadProblem problem={projects.problem} />}
          </DashboardPanel>
        </div>
      </div>
      <div className="grid items-start gap-4 lg:grid-cols-2">
        {tasks.data ? <TaskSummary items={tasks.data.items} /> : null}
        <DashboardPanel id="operations-pipeline" title="Review pipeline">
          {incompleteHistory ? <LoadProblem problem="Could not load all update states." /> : <ReviewPipeline counts={reviewCounts(history)} />}
        </DashboardPanel>
      </div>
    </div>
  );
}
