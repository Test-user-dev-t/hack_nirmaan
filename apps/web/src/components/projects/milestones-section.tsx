import { Activity as ActivityIcon, AlertTriangle, CalendarClock, CheckCircle2, Clock, Flag, Upload } from "lucide-react";
import { Badge, type BadgeProps } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { SplitLayout } from "@/components/ui/split-layout";
import { cn } from "@/lib/utils";
import {
  ACTIVITY_STATE_LABELS,
  MILESTONE_STATUS_LABELS,
  formatDate,
  type MilestoneStatus,
  type ProjectDetail,
} from "@nirman/shared";
import { AddMilestoneForm } from "./add-milestone-form";
import { ActivityPlanForm } from "./activity-plan-form";
import { addActivityAction, updateActivityAction } from "@/lib/project-actions";
import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";

const STATUS: Record<MilestoneStatus, { variant: BadgeProps["variant"]; Icon: typeof Clock; dot: string }> = {
  upcoming: { variant: "secondary", Icon: CalendarClock, dot: "bg-slate-300" },
  due_soon: { variant: "warning", Icon: Clock, dot: "bg-amber-500" },
  overdue: { variant: "danger", Icon: AlertTriangle, dot: "bg-red-500" },
};

export function MilestonesSection({
  project,
  canManage,
  canPlanActivities,
  discussion,
}: {
  project: ProjectDetail;
  canManage: boolean;
  canPlanActivities: boolean;
  discussion?: React.ReactNode;
}) {
  const aside = canManage ? (
    <Card>
      <CardHeader>
        <CardTitle>Add milestone</CardTitle>
        <CardDescription>A dated checkpoint the project commits to.</CardDescription>
      </CardHeader>
      <CardContent>
        <AddMilestoneForm projectId={project.id} />
      </CardContent>
    </Card>
  ) : null;

  return (
    <SplitLayout aside={aside} jumpLabel="Add a milestone">
      <Card>
        <CardHeader actions={canManage ? <Link href={`/projects/${project.id}/import`} className={buttonVariants({ variant: "outline", size: "sm" })}><Upload aria-hidden="true" />Import plan</Link> : undefined}>
          <CardTitle>Milestones</CardTitle>
          <CardDescription>In date order. Status is worked out from today&rsquo;s date.</CardDescription>
        </CardHeader>
        <CardContent>
          {project.milestones.length === 0 ? (
            <EmptyState icon={Flag} title="No milestones yet" description="Add the first checkpoint for this project." />
          ) : (
            <ol className="relative space-y-0">
              {project.milestones.map((milestone, index) => {
                const { variant, Icon, dot } = STATUS[milestone.status];
                const StatusIcon = milestone.isComplete ? CheckCircle2 : Icon;
                const last = index === project.milestones.length - 1;
                return (
                  <li key={milestone.id} className="relative flex gap-4 pb-6 last:pb-0">
                    {last ? null : <span className="absolute left-[7px] top-5 h-full w-px bg-slate-200" aria-hidden="true" />}
                    <span className={cn("relative mt-1.5 h-[15px] w-[15px] shrink-0 rounded-full ring-4 ring-white", dot)} aria-hidden="true" />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <p className="font-medium break-words text-slate-900">{milestone.title}</p>
                        <Badge variant={milestone.isComplete ? "success" : variant}>
                          <StatusIcon aria-hidden="true" />
                          {milestone.isComplete ? "Completed" : MILESTONE_STATUS_LABELS[milestone.status]}
                        </Badge>
                      </div>
                      <p className="text-sm text-slate-500 tabular-nums">Due {formatDate(milestone.targetDate)}</p>
                      {milestone.description ? (
                        <p className="mt-1 text-sm text-slate-600 break-words">{milestone.description}</p>
                      ) : null}
                      <div className="mt-3 space-y-2 border-l border-slate-200 pl-3">
                        {milestone.activities.map((activity) => (
                          <article key={activity.id} className="rounded-lg border border-slate-200 bg-slate-50/70 p-3">
                            <div className="flex flex-wrap items-start justify-between gap-2">
                              <div className="min-w-0">
                                <p className="flex items-start gap-2 font-medium text-slate-800">
                                  <ActivityIcon className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
                                  <span>{activity.title}</span>
                                </p>
                                <p className="mt-1 text-xs text-slate-500">
                                  {[activity.ownerName, activity.siteName, activity.startDate ? `Starts ${formatDate(activity.startDate)}` : null, activity.dueDate ? `Due ${formatDate(activity.dueDate)}` : null, activity.budgetAmount ? `Budget ₹${activity.budgetAmount}` : null].filter(Boolean).join(" · ") || "No owner or dates set"}
                                </p>
                                {activity.expectedEvidence ? <p className="mt-1 text-xs text-slate-600">Evidence: {activity.expectedEvidence}</p> : null}
                              </div>
                              {activity.status ? (
                                <Badge variant={activity.status === "COMPLETED" ? "success" : activity.status === "BLOCKED" ? "danger" : activity.status === "IN_PROGRESS" ? "warning" : "secondary"}>
                                  {ACTIVITY_STATE_LABELS[activity.status]}
                                </Badge>
                              ) : <Badge variant="outline">Awaiting first approved update</Badge>}
                            </div>
                            {canPlanActivities ? (
                              <details className="mt-2">
                                <summary className="cursor-pointer text-xs font-medium text-indigo-700">Edit activity plan</summary>
                                <div className="mt-3 rounded-md border border-slate-200 bg-white p-3">
                                  <ActivityPlanForm
                                    action={updateActivityAction.bind(null, project.id, activity.id)}
                                    submitLabel="Save activity"
                                    members={project.members.map(({ id, name }) => ({ id, name }))}
                                    sites={project.sites}
                                    activity={activity}
                                  />
                                </div>
                              </details>
                            ) : null}
                          </article>
                        ))}
                        {milestone.activities.length === 0 ? <p className="text-xs text-slate-500">No activities planned yet.</p> : null}
                        {canPlanActivities ? (
                          <details>
                            <summary className="cursor-pointer text-xs font-medium text-indigo-700">Add activity</summary>
                            <div className="mt-3 rounded-md border border-slate-200 bg-white p-3">
                              <ActivityPlanForm
                                action={addActivityAction.bind(null, project.id, milestone.id)}
                                submitLabel="Add activity"
                                members={project.members.map(({ id, name }) => ({ id, name }))}
                                sites={project.sites}
                              />
                            </div>
                          </details>
                        ) : null}
                      </div>
                    </div>
                  </li>
                );
              })}
            </ol>
          )}
        </CardContent>
      </Card>
      {discussion}
    </SplitLayout>
  );
}
