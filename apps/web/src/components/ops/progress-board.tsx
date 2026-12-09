import Link from "next/link";
import { CalendarClock, ClipboardCheck, ClipboardList, FolderOpen, RotateCcw, TriangleAlert, Upload } from "lucide-react";
import { formatDate, type CheckQueueItem, type DashboardSummary, type ProjectListItem, type SubmissionListItem } from "@nirman/shared";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { StatCard } from "@/components/ui/stat-card";
import { apiGet } from "@/lib/api-server";
import { LoadProblem } from "./load-problem";
import { progressHref, returnedUpdates, summarizeAssignedTasks, type TaskDto } from "./ops-data";
import { loadOperationsData } from "./server-data";

const taskStatus: Record<TaskDto["status"], string> = {
  TODO: "To do",
  IN_PROGRESS: "In progress",
  BLOCKED: "Blocked",
  DONE: "Done",
};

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

  return (
    <div className="space-y-6">
      <PageHeader
        title="Operations workspace"
        description={`${name}, track work assigned by Partnership, check field updates, and send in your progress.`}
        actions={
          <>
            <Link href="/field-requests" className={buttonVariants({ variant: "outline" })}>Field account requests</Link>
            <Link href={progressHref({ submit: "1" })} className={buttonVariants()}>
              <Upload aria-hidden="true" /> Upload progress to Partnership
            </Link>
          </>
        }
      />
      <section aria-label="Workload summary" className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-5">
        <StatCard label="Assigned projects" value={projects.data?.projects.length ?? "–"} icon={FolderOpen} href="#assigned-projects" />
        <StatCard label="Tasks due today" value={assignments?.dueToday ?? "–"} icon={CalendarClock} tone="amber" href="#priority-tasks" />
        <StatCard label="Tasks overdue" value={assignments?.overdue ?? "–"} icon={TriangleAlert} tone="red" href="#priority-tasks" />
        <StatCard label="Updates requiring correction" value={incompleteHistory ? "–" : returned.length} icon={RotateCcw} tone="amber" href="#returned-updates" />
        <StatCard label="Awaiting first check" value={checks?.length ?? "–"} icon={ClipboardCheck} href="#first-check" />
      </section>
      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]">
        <div className="min-w-0 space-y-6">
          <Card id="priority-tasks" className="scroll-mt-20 shadow-none">
            <CardHeader><CardTitle>Priority tasks</CardTitle></CardHeader>
            <CardContent>
              {assignments && today ? (
                assignments.open.length ? (
                  <ul className="divide-y divide-border">
                    {assignments.open.map((task) => (
                      <li key={task.id} className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0">
                        <div className="min-w-0 flex-1 basis-48 space-y-1">
                          <p className="break-words text-sm font-semibold">{task.title}</p>
                          <p className="break-words text-sm text-muted-foreground">{task.projectName} · {taskStatus[task.status]}</p>
                          <div className="flex flex-wrap gap-2">
                            <Badge variant={task.dueDate < today ? "danger" : task.dueDate === today ? "warning" : "secondary"}>
                              <CalendarClock aria-hidden="true" />
                              {task.dueDate < today ? `Overdue · ${formatDate(task.dueDate)}` : task.dueDate === today ? "Due today" : `Due ${formatDate(task.dueDate)}`}
                            </Badge>
                            {task.priority === "HIGH" ? <Badge variant="outline">High priority</Badge> : null}
                          </div>
                        </div>
                        <Link
                          href={progressHref({ taskId: task.id })}
                          aria-label={`Upload progress for ${task.title}`}
                          className={buttonVariants({ variant: "outline", size: "sm" })}
                        >
                          Upload progress
                        </Link>
                      </li>
                    ))}
                  </ul>
                ) : <EmptyState icon={ClipboardList} title="No open tasks" description="Tasks assigned to you by Partnership will appear here." />
              ) : <LoadProblem problem={tasks.problem ?? calendar.problem ?? "Could not load your tasks."} />}
            </CardContent>
          </Card>

          <Card id="first-check" className="scroll-mt-20 shadow-none">
            <CardHeader><CardTitle>First-check queue</CardTitle></CardHeader>
            <CardContent>
              {checks ? (
                checks.length ? (
                  <ul className="divide-y divide-border">
                    {checks.map((check) => (
                      <li key={check.submissionId} className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0">
                        <div className="min-w-0 flex-1 basis-48 space-y-1">
                          <p className="break-words text-sm font-semibold">{check.projectName}{check.siteName ? ` · ${check.siteName}` : ""}</p>
                          <p className="break-words text-sm text-muted-foreground">{check.submittedByName} · {formatDate(check.periodStart)} to {formatDate(check.periodEnd)}</p>
                          {check.isCorrection ? <Badge variant="secondary">Revised update</Badge> : null}
                        </div>
                        <Link
                          href={progressHref({ projectId: check.projectId, check: check.submissionId })}
                          aria-label={`Check update from ${check.submittedByName} for ${check.projectName}, ${formatDate(check.periodEnd)}`}
                          className={buttonVariants({ variant: "outline", size: "sm" })}
                        >
                          Check update
                        </Link>
                      </li>
                    ))}
                  </ul>
                ) : <EmptyState icon={ClipboardCheck} title="No field updates waiting" description="New updates from field staff will appear here for a first check." />
              ) : <LoadProblem problem={queue.problem ?? "Could not load the first-check queue."} />}
            </CardContent>
          </Card>
        </div>

        <div className="min-w-0 space-y-6">
          <Card id="returned-updates" className="scroll-mt-20 shadow-none">
            <CardHeader actions={returned.length ? <Badge variant="warning"><RotateCcw aria-hidden="true" /> Action needed</Badge> : null}>
              <CardTitle>Updates requiring correction</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {incompleteHistory ? <LoadProblem problem="Some returned updates could not be loaded. Reload the page to try again." /> : null}
              {returned.length ? (
                <ul className="divide-y divide-border">
                  {returned.map(({ project, submission }) => (
                    <li key={submission.id} className="space-y-2 py-3 first:pt-0 last:pb-0">
                      <p className="break-words text-sm font-semibold">{project.name}</p>
                      <p className="break-words text-sm text-muted-foreground">{submission.submittedByName} · {formatDate(submission.periodStart)} to {formatDate(submission.periodEnd)}</p>
                      <Link
                        href={progressHref({ projectId: project.id, corrects: submission.id })}
                        aria-label={`View returned update from ${submission.submittedByName} for ${project.name}, ${formatDate(submission.periodEnd)}`}
                        className={buttonVariants({ variant: "outline", size: "sm" })}
                      >
                        View returned update
                      </Link>
                    </li>
                  ))}
                </ul>
              ) : !incompleteHistory ? <EmptyState icon={RotateCcw} title="No updates to correct" /> : null}
            </CardContent>
          </Card>
          <Card id="assigned-projects" className="scroll-mt-20 shadow-none">
            <CardHeader><CardTitle>My assigned projects</CardTitle></CardHeader>
            <CardContent>
              {projects.data ? (
                projects.data.projects.length ? (
                  <ul className="divide-y divide-border">
                    {projects.data.projects.map((project) => (
                      <li key={project.id} className="py-3 first:pt-0 last:pb-0">
                        <Link
                          href={`/projects/${encodeURIComponent(project.id)}?tab=progress`}
                          className="break-words text-sm font-semibold text-primary underline-offset-4 hover:underline"
                        >
                          {project.name}
                        </Link>
                        <p className="break-words text-sm text-muted-foreground">{[project.code, ...project.partners].join(" · ")}</p>
                      </li>
                    ))}
                  </ul>
                ) : <EmptyState icon={FolderOpen} title="No assigned projects" description="Projects will appear here once you join their team." />
              ) : <LoadProblem problem={projects.problem} />}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
