"use client";

import { useState } from "react";
import { Activity as ActivityIcon, AlertTriangle, CalendarClock, CheckCircle2, Clock, Flag, LayoutGrid, List, Upload } from "lucide-react";
import { Badge, type BadgeProps } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { SplitLayout } from "@/components/ui/split-layout";
import { cn } from "@/lib/utils";
import {
  ACTIVITY_STATE_LABELS,
  MILESTONE_STATUS_LABELS,
  formatDate,
  type ActivityRow,
  type CommentsResponse,
  type MilestoneStatus,
  type ProjectDetail,
} from "@nirman/shared";
import { DiscussionSection } from "@/components/reviews/discussion-section";
import { AddMilestoneForm } from "./add-milestone-form";
import { ActivityPlanForm } from "./activity-plan-form";
import { addActivityAction, updateActivityAction } from "@/lib/project-actions";
import Link from "next/link";
import { Button, buttonVariants } from "@/components/ui/button";

const STATUS: Record<MilestoneStatus, { variant: BadgeProps["variant"]; Icon: typeof Clock; dot: string }> = {
  upcoming: { variant: "secondary", Icon: CalendarClock, dot: "bg-slate-300" },
  due_soon: { variant: "warning", Icon: Clock, dot: "bg-nirmaan-yellow" },
  overdue: { variant: "danger", Icon: AlertTriangle, dot: "bg-indigo-900" },
};

export function MilestonesSection({
  project,
  canManage,
  canPlan,
  activities,
  discussion,
}: {
  project: ProjectDetail;
  canManage: boolean;
  canPlan: boolean;
  activities: ActivityRow[];
  discussion: CommentsResponse;
}) {
  const [view, setView] = useState<"list" | "kanban" | "timeline">("list");
  const [selectedId, setSelectedId] = useState("");
  const [selectedKind, setSelectedKind] = useState<"activity" | "milestone">("activity");
  const open = activities.filter((activity) => !activity.archivedAt);
  const blockers = discussion.comments.filter((comment) => comment.isBlocker && !comment.resolvedAt);
  const blocked = new Set(blockers.filter((comment) => comment.target.kind === "activity").map((comment) => comment.target.id));
  const selected = open.find((activity) => selectedKind === "activity" && activity.id === selectedId);
  const targeted = selectedId ? {
    comments: discussion.comments.filter((comment) => comment.target.kind === selectedKind && comment.target.id === selectedId),
    targets: discussion.targets.filter((target) => target.kind === selectedKind && target.id === selectedId),
  } : discussion;

  function selectDiscussion(kind: "activity" | "milestone", id: string) {
    setSelectedKind(kind);
    setSelectedId(id);
    document.getElementById("discussion")?.focus();
  }

  function activityButton(activity: ActivityRow) {
    return (
      <button type="button" aria-pressed={selected?.id === activity.id} onClick={() => selectDiscussion("activity", activity.id)}
        className="w-full min-w-0 rounded-lg border border-slate-200 bg-white p-3 text-left text-sm hover:border-indigo-400 aria-pressed:border-indigo-400 aria-pressed:bg-indigo-50">
        <span className="block break-words font-semibold">{activity.title}</span>
        <span className="mt-0.5 block text-xs text-slate-500">{activity.ownerName ?? "Unassigned"} · {activity.dueDate ? `Due ${formatDate(activity.dueDate)}` : "No due date"}</span>
        {blocked.has(activity.id) ? <Badge variant="danger" className="mt-2"><AlertTriangle aria-hidden="true" /> Open blocker</Badge> : null}
      </button>
    );
  }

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
        <CardHeader actions={
          <div role="group" aria-label="Milestone and activity view" className="flex flex-wrap gap-1">
            <Button type="button" size="sm" aria-pressed={view === "list"} variant={view === "list" ? "secondary" : "ghost"} onClick={() => setView("list")}><List aria-hidden="true" /> List</Button>
            <Button type="button" size="sm" aria-pressed={view === "kanban"} variant={view === "kanban" ? "secondary" : "ghost"} onClick={() => setView("kanban")}><LayoutGrid aria-hidden="true" /> Kanban</Button>
            <Button type="button" size="sm" aria-pressed={view === "timeline"} variant={view === "timeline" ? "secondary" : "ghost"} onClick={() => setView("timeline")}><CalendarClock aria-hidden="true" /> Timeline</Button>
            {canManage ? <Link href={`/projects/${project.id}/import`} className={buttonVariants({ variant: "outline", size: "sm" })}><Upload aria-hidden="true" /> Import plan</Link> : null}
          </div>
        }>
          <CardTitle>Milestones &amp; activities</CardTitle>
          <CardDescription>Track field execution and discuss blockers with the team.</CardDescription>
        </CardHeader>
        <CardContent>
          {project.milestones.length === 0 ? (
            <EmptyState icon={Flag} title="No milestones yet" description="Add the first checkpoint for this project." />
          ) : view === "kanban" ? (
            <div className="grid gap-3 sm:grid-cols-2">
              {[
                { label: "Open blocker", items: open.filter((activity) => blocked.has(activity.id)) },
                { label: "No open blocker", items: open.filter((activity) => !blocked.has(activity.id)) },
              ].map((lane) => (
                <section aria-label={lane.label} key={lane.label} className="min-w-0 rounded-lg border border-slate-200 bg-slate-50 p-3">
                  <h3 className="mb-3 text-sm font-semibold">{lane.label} ({lane.items.length})</h3>
                  {lane.items.length ? <ul className="space-y-2">{lane.items.map((activity) => <li key={activity.id}>{activityButton(activity)}</li>)}</ul> : <p className="text-sm text-slate-500">No activities</p>}
                </section>
              ))}
            </div>
          ) : view === "timeline" ? (
            <ol className="space-y-3 border-l border-slate-200 pl-4">
              {project.milestones.map((milestone) => (
                <li key={milestone.id} className="text-sm">
                  <p className="text-slate-600 tabular-nums">{formatDate(milestone.targetDate)}</p>
                  <button type="button" className="text-left font-semibold text-indigo-700 hover:underline" onClick={() => selectDiscussion("milestone", milestone.id)}>{milestone.title}</button>
                </li>
              ))}
            </ol>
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
                        <button type="button" className="text-left font-medium break-words text-slate-900 hover:underline" onClick={() => selectDiscussion("milestone", milestone.id)}>{milestone.title}</button>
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
                        {milestone.activities.filter((activity) => open.some(({ id }) => id === activity.id)).map((activity) => (
                          <article key={activity.id} className="rounded-lg border border-slate-200 bg-slate-50/70 p-3">
                            <div className="flex flex-wrap items-start justify-between gap-2">
                              <div className="min-w-0">
                                <p className="flex items-start gap-2 font-medium text-slate-800">
                                  <ActivityIcon className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
                                  <button type="button" aria-pressed={selected?.id === activity.id} className="text-left hover:underline" onClick={() => selectDiscussion("activity", activity.id)}>{activity.title}</button>
                                </p>
                                <p className="mt-1 text-xs text-slate-500">
                                  {[activity.ownerName, activity.siteName, activity.dueDate ? `Due ${formatDate(activity.dueDate)}` : null].filter(Boolean).join(" · ") || "No owner or due date"}
                                </p>
                                {activity.expectedEvidence ? <p className="mt-1 text-xs text-slate-600">Evidence: {activity.expectedEvidence}</p> : null}
                              </div>
                              {blocked.has(activity.id) ? <Badge variant="danger"><AlertTriangle aria-hidden="true" /> Open blocker</Badge> : null}
                              {activity.status ? (
                                <Badge variant={activity.status === "COMPLETED" ? "success" : activity.status === "BLOCKED" ? "danger" : activity.status === "IN_PROGRESS" ? "warning" : "secondary"}>
                                  {ACTIVITY_STATE_LABELS[activity.status]}
                                </Badge>
                              ) : <Badge variant="outline">Awaiting first approved update</Badge>}
                            </div>
                            {canPlan ? (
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
                        {canPlan ? (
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
      <div id="discussion" tabIndex={-1} className="scroll-mt-20 space-y-2">
        <DiscussionSection
          projectId={project.id}
          data={targeted}
          canComment={canPlan}
          actions={selectedId ? <Button type="button" variant="outline" size="sm" onClick={() => setSelectedId("")}>Show all discussions</Button> : null}
        />
      </div>
    </SplitLayout>
  );
}
