"use client";

import { useState } from "react";
import { AlertTriangle, CalendarClock, Clock, Flag, LayoutGrid, List } from "lucide-react";
import { MILESTONE_STATUS_LABELS, formatDate, type ActivityRow, type CommentsResponse, type MilestoneStatus, type ProjectDetail } from "@nirman/shared";
import { CommentsPanel } from "@/components/reviews/comments-panel";
import { Badge, type BadgeProps } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { AddMilestoneForm } from "./add-milestone-form";

const STATUS: Record<MilestoneStatus, { variant: BadgeProps["variant"]; Icon: typeof Clock }> = {
  upcoming: { variant: "secondary", Icon: CalendarClock },
  due_soon: { variant: "warning", Icon: Clock },
  overdue: { variant: "danger", Icon: AlertTriangle },
};

export function MilestonesSection({ project, canManage, activities, discussion }: {
  project: ProjectDetail;
  canManage: boolean;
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
        className="w-full min-w-0 rounded-lg border border-border bg-card p-3 text-left text-sm hover:border-ring aria-pressed:border-ring aria-pressed:bg-primary-muted">
        <span className="block break-words font-semibold">{activity.title}</span>
        <span className="mt-0.5 block text-xs text-muted-foreground">{activity.ownerName ?? "Unassigned"} · {activity.dueDate ? `Due ${formatDate(activity.dueDate)}` : "No due date"}</span>
        {blocked.has(activity.id) ? <Badge variant="danger" className="mt-2"><AlertTriangle aria-hidden="true" /> Open blocker</Badge> : null}
      </button>
    );
  }

  return (
    <div className="space-y-4" id="milestones-activities">
      <Card>
        <CardHeader actions={
          <div role="group" aria-label="Milestone and activity view" className="flex flex-wrap gap-1">
            <Button type="button" size="sm" aria-pressed={view === "list"} variant={view === "list" ? "secondary" : "ghost"} onClick={() => setView("list")}><List aria-hidden="true" /> List</Button>
            <Button type="button" size="sm" aria-pressed={view === "kanban"} variant={view === "kanban" ? "secondary" : "ghost"} onClick={() => setView("kanban")}><LayoutGrid aria-hidden="true" /> Kanban</Button>
            <Button type="button" size="sm" aria-pressed={view === "timeline"} variant={view === "timeline" ? "secondary" : "ghost"} onClick={() => setView("timeline")}><CalendarClock aria-hidden="true" /> Timeline</Button>
          </div>
        }>
          <CardTitle>Milestones &amp; activities</CardTitle>
          <CardDescription>Track field execution and discuss blockers with the team.</CardDescription>
        </CardHeader>
        <CardContent>
          {project.milestones.length === 0 ? (
            <EmptyState icon={Flag} title="No milestones yet" description="Project checkpoints and their activities will appear here." />
          ) : view === "kanban" ? (
            <div className="grid gap-3 sm:grid-cols-2">
              {[
                { label: "Open blocker", items: open.filter((activity) => blocked.has(activity.id)) },
                { label: "No open blocker", items: open.filter((activity) => !blocked.has(activity.id)) },
              ].map((lane) => (
                <section aria-label={lane.label} key={lane.label} className="min-w-0 rounded-lg border border-border bg-muted p-3">
                  <h3 className="mb-3 text-sm font-semibold">{lane.label} ({lane.items.length})</h3>
                  {lane.items.length ? <ul className="space-y-2">{lane.items.map((activity) => <li key={activity.id}>{activityButton(activity)}</li>)}</ul> : <p className="text-sm text-muted-foreground">No activities</p>}
                </section>
              ))}
            </div>
          ) : view === "timeline" ? (
            <ol className="space-y-3 border-l border-border pl-4">
              {project.milestones.map((milestone) => (
                <li key={milestone.id} className="text-sm">
                  <p className="text-muted-foreground tabular-nums">{formatDate(milestone.targetDate)}</p>
                  <button type="button" className="text-left font-semibold text-primary hover:underline" onClick={() => selectDiscussion("milestone", milestone.id)}>{milestone.title}</button>
                </li>
              ))}
            </ol>
          ) : (
            <div className="space-y-3">
              {project.milestones.map((milestone) => {
                const { variant, Icon } = STATUS[milestone.status];
                const items = open.filter((activity) => activity.milestoneId === milestone.id);
                return (
                  <details key={milestone.id} open className="min-w-0 rounded-lg border border-border">
                    <summary className="cursor-pointer rounded-lg bg-muted px-3 py-3 text-sm">
                      <span className="break-words font-semibold">{milestone.title}</span>
                      <span className="mt-2 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                        Due {formatDate(milestone.targetDate)} · {items.length} {items.length === 1 ? "activity" : "activities"}
                        <Badge variant={variant}><Icon aria-hidden="true" />{MILESTONE_STATUS_LABELS[milestone.status]}</Badge>
                      </span>
                    </summary>
                    <div className="space-y-2 p-3">
                      {milestone.description ? <p className="break-words text-sm text-muted-foreground">{milestone.description}</p> : null}
                      {items.length ? <ul className="space-y-2">{items.map((activity) => <li key={activity.id}>{activityButton(activity)}</li>)}</ul> : <p className="text-sm text-muted-foreground">No activities yet.</p>}
                      <button type="button" className="text-sm font-semibold text-primary hover:underline" onClick={() => selectDiscussion("milestone", milestone.id)}>Discuss {milestone.title}</button>
                    </div>
                  </details>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <Card id="discussion" tabIndex={-1} role="region" aria-labelledby="discussion-heading" className="scroll-mt-6">
          <CardHeader actions={selectedId ? <Button type="button" variant="outline" size="sm" onClick={() => setSelectedId("")}>Show all comments</Button> : undefined}>
            <CardTitle id="discussion-heading">{selected?.title ?? (selectedId ? targeted.targets[0]?.label : undefined) ?? "Comments and blockers"}</CardTitle>
            {selected ? <CardDescription>{selected.ownerName ?? "Unassigned"} · {selected.dueDate ? `Due ${formatDate(selected.dueDate)}` : "No due date"}{selected.siteName ? ` · ${selected.siteName}` : ""}</CardDescription> : null}
          </CardHeader>
          <CardContent>
            {selected?.expectedEvidence ? <p className="mb-4 text-sm text-muted-foreground">Expected evidence · {selected.expectedEvidence}</p> : null}
            <CommentsPanel key={selectedId} projectId={project.id} data={targeted} />
          </CardContent>
        </Card>
        {canManage ? (
          <Card>
            <CardHeader><CardTitle>Add milestone</CardTitle></CardHeader>
            <CardContent><AddMilestoneForm projectId={project.id} /></CardContent>
          </Card>
        ) : null}
      </div>
    </div>
  );
}
