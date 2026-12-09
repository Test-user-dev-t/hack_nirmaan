import Link from "next/link";
import { FolderOpen } from "lucide-react";
import {
  formatDate,
  type ActivityRow,
  type KpiProgress,
  type ProjectDetail,
  type ProjectListItem,
  type SubmissionDetail,
  type SubmissionFormContext,
} from "@nirman/shared";
import { SubmissionForm } from "@/components/submissions/submission-form";
import { Alert } from "@/components/ui/alert";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { PageHeader } from "@/components/ui/page-header";
import { apiGet } from "@/lib/api-server";
import { LoadProblem } from "./load-problem";
import { progressHref, type TaskDto } from "./ops-data";
import { loadOperationsData } from "./server-data";

export async function ProgressEditor({
  taskId,
  projectId,
  corrects,
  userId,
}: {
  taskId?: string;
  projectId?: string;
  corrects?: string;
  userId: string;
}) {
  const crumbs = [{ label: "Progress", href: "/progress" }, { label: corrects ? "Correct update" : "Submit update" }];
  const taskResult = taskId
    ? await loadOperationsData(apiGet<{ items: TaskDto[] }>("/api/tasks?scope=assigned"), "Could not load the assigned task.")
    : null;
  const task = taskResult?.data?.items.find((item) => item.id === taskId);
  const selectedId = taskId ? task?.projectId : projectId;
  const detail = selectedId && corrects && !taskId
    ? await loadOperationsData(
      apiGet<{ submission: SubmissionDetail }>(`/api/projects/${encodeURIComponent(selectedId)}/submissions/${encodeURIComponent(corrects)}`),
      "Could not load the returned update."
    )
    : null;
  const item = detail?.data?.submission;
  const review = item?.reviews[0];

  return (
    <div className="space-y-6">
      <PageHeader
        title={corrects ? "Correct progress update" : "Submit progress update"}
        crumbs={crumbs}
        description="Report KPI figures, flag challenges, and attach photo evidence for Partnership review."
      />
      {taskId && !task ? (
        <LoadProblem problem={taskResult?.problem ?? "This task is no longer assigned to you."} href="/progress" />
      ) : null}
      {task ? (
        <Alert title={task.title}>
          <p>{task.projectName} · Due {formatDate(task.dueDate)}</p>
          {task.description ? <p className="whitespace-pre-wrap">{task.description}</p> : null}
        </Alert>
      ) : null}
      {detail?.problem ? <LoadProblem problem={detail.problem} href="/progress#returned-updates" /> : null}
      {item && (item.state !== "changes_requested" || item.supersededById) ? (
        <LoadProblem problem="This update no longer needs correction." href="/progress#returned-updates" />
      ) : null}
      {selectedId && item && item.state === "changes_requested" && !item.supersededById ? (
        review?.decision === "CHANGES_REQUESTED" ? (
          <Alert variant="warning" title={`Changes requested by ${review.reviewerName}`}>
            <p className="whitespace-pre-wrap">{review.comment}</p>
            <p>Send a revised update. The original update and its photos stay in the project history.</p>
          </Alert>
        ) : (
          <Alert variant="warning" title="Waiting for a field correction">
            <p>{item.submittedByName} needs to send a revised update for a new first check.</p>
            <Link href={`/projects/${encodeURIComponent(selectedId)}/submissions/${encodeURIComponent(item.id)}`} className="font-semibold underline underline-offset-2">
              View the returned update
            </Link>
          </Alert>
        )
      ) : null}
      {selectedId && (!corrects || (item?.state === "changes_requested" && !item.supersededById && review?.decision === "CHANGES_REQUESTED")) ? (
        <ProjectSubmission projectId={selectedId} task={task} corrects={corrects} userId={userId} />
      ) : !taskId && !corrects ? <ChooseProject /> : null}
    </div>
  );
}

async function ChooseProject() {
  const projects = await loadOperationsData(apiGet<{ projects: ProjectListItem[] }>("/api/projects"), "Could not load your projects.");
  return (
    <Card className="max-w-3xl shadow-none">
      <CardHeader>
        <CardTitle>Project and reporting period</CardTitle>
        <CardDescription>Choose a project to see its milestones, indicators, and reporting dates.</CardDescription>
      </CardHeader>
      <CardContent>
        {projects.data ? (
          projects.data.projects.length ? (
            <form action="/progress" method="get" className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="progress-project">Project</Label>
                <NativeSelect id="progress-project" name="projectId" required defaultValue="">
                  <option value="" disabled>Select a project</option>
                  {projects.data.projects.map((project) => (
                    <option key={project.id} value={project.id}>{project.name} · {project.code}</option>
                  ))}
                </NativeSelect>
              </div>
              <Button type="submit">Continue to reporting period</Button>
            </form>
          ) : <EmptyState icon={FolderOpen} title="No projects to report on" description="Projects will appear here once you join their team." />
        ) : <LoadProblem problem={projects.problem} href="/progress" />}
      </CardContent>
    </Card>
  );
}

async function ProjectSubmission({ projectId, task, corrects, userId }: { projectId: string; task?: TaskDto; corrects?: string; userId: string }) {
  const path = `/api/projects/${encodeURIComponent(projectId)}`;
  const query = corrects ? `?${new URLSearchParams({ corrects })}` : "";
  const [project, context, activities, approved] = await Promise.all([
    loadOperationsData(apiGet<{ project: ProjectDetail }>(path), "Could not load the project."),
    loadOperationsData(apiGet<SubmissionFormContext>(`${path}/submissions/form${query}`), "Could not load the submission form."),
    loadOperationsData(apiGet<{ activities: ActivityRow[] }>(`${path}/activities`), "Could not load the activities linked to milestones."),
    loadOperationsData(apiGet<{ kpis: KpiProgress[] }>(`/api/dashboard/projects/${encodeURIComponent(projectId)}/kpis`), "Could not load approved project totals."),
  ]);
  if (!project.data || !context.data || !activities.data) {
    return <LoadProblem problem={project.problem ?? context.problem ?? activities.problem ?? "Could not load the progress form."} href="/progress" />;
  }
  const selection = project.data.project;
  if (!context.data.kpis.length && !context.data.activities.length) {
    return <EmptyState icon={FolderOpen} title="No indicators or activities to update" description={`Progress can be sent when indicators or activities have been set up for ${selection.name}.`} />;
  }
  const taskActivity = activities.data.activities.find((activity) => activity.id === task?.activityId);
  const milestoneId = task?.milestoneId ?? taskActivity?.milestoneId;
  return (
    <Card className="max-w-4xl shadow-none">
      <CardHeader actions={!task && !corrects ? (
        <Link href={progressHref({ submit: "1" })} className={buttonVariants({ variant: "outline", size: "sm" })}>Change project</Link>
      ) : null}>
        <CardTitle>{selection.name}</CardTitle>
        <CardDescription>{selection.code}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {approved.problem ? <Alert variant="warning">{approved.problem} You can still enter progress.</Alert> : null}
        {task && ((task.milestoneId && !selection.milestones.some((milestone) => milestone.id === task.milestoneId)) ||
          (task.activityId && !context.data.activities.some((activity) => activity.id === task.activityId))) ? (
          <Alert variant="warning">Part of this task’s original assignment is unavailable. Choose from the project’s current milestones and activities.</Alert>
        ) : null}
        <SubmissionForm
          key={task?.id ?? corrects ?? projectId}
          projectId={projectId}
          context={context.data}
          operations={{
            userId,
            taskId: task?.id,
            initialMilestoneId: milestoneId,
            taskActivityId: task?.activityId ?? undefined,
            milestones: selection.milestones.map(({ id, title }) => ({ id, title })),
            activityMilestones: Object.fromEntries(activities.data.activities.map(({ id, milestoneId }) => [id, milestoneId])),
            approvedTotals: Object.fromEntries((approved.data?.kpis ?? []).filter(({ aggregation }) => aggregation === "INCREMENTAL")
              .map(({ kpiId, achieved }) => [kpiId, achieved])),
            targets: Object.fromEntries(selection.kpis.map(({ id, current }) => [id, current?.targetValue ?? null])),
          }}
        />
      </CardContent>
    </Card>
  );
}
