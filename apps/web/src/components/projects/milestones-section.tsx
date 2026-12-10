import { AlertTriangle, CalendarClock, Clock, Flag } from "lucide-react";
import { Badge, type BadgeProps } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { SplitLayout } from "@/components/ui/split-layout";
import { cn } from "@/lib/utils";
import {
  MILESTONE_STATUS_LABELS,
  formatDate,
  type MilestoneStatus,
  type ProjectDetail,
} from "@nirman/shared";
import { AddMilestoneForm } from "./add-milestone-form";

const STATUS: Record<MilestoneStatus, { variant: BadgeProps["variant"]; Icon: typeof Clock; dot: string }> = {
  upcoming: { variant: "secondary", Icon: CalendarClock, dot: "bg-line-strong" },
  due_soon: { variant: "warning", Icon: Clock, dot: "bg-warn" },
  overdue: { variant: "danger", Icon: AlertTriangle, dot: "bg-bad" },
};

export function MilestonesSection({
  project,
  canManage,
  discussion,
}: {
  project: ProjectDetail;
  canManage: boolean;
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

  const overdue = project.milestones.filter((m) => m.status === "overdue").length;
  const dueSoon = project.milestones.filter((m) => m.status === "due_soon").length;
  const upcoming = project.milestones.length - overdue - dueSoon;

  return (
    <SplitLayout aside={aside} jumpLabel="Add a milestone">
      <Card>
        <CardHeader
          actions={
            project.milestones.length > 0 ? (
              <div className="flex flex-wrap gap-1.5">
                {overdue > 0 ? <Badge variant="danger">{overdue} overdue</Badge> : null}
                {dueSoon > 0 ? <Badge variant="warning">{dueSoon} due soon</Badge> : null}
                {upcoming > 0 ? <Badge variant="secondary">{upcoming} upcoming</Badge> : null}
              </div>
            ) : undefined
          }
        >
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
                const last = index === project.milestones.length - 1;
                return (
                  <li key={milestone.id} className="relative flex gap-4 pb-6 last:pb-0">
                    {last ? null : <span className="absolute left-[7px] top-5 h-full w-px bg-line" aria-hidden="true" />}
                    <span className={cn("relative mt-1.5 h-[15px] w-[15px] shrink-0 rounded-full ring-4 ring-surface", dot)} aria-hidden="true" />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <p className="font-medium break-words text-ink">{milestone.title}</p>
                        <Badge variant={variant}>
                          <Icon aria-hidden="true" />
                          {MILESTONE_STATUS_LABELS[milestone.status]}
                        </Badge>
                      </div>
                      <p className="text-sm text-ink-3 tabular-nums">Due {formatDate(milestone.targetDate)}</p>
                      {milestone.description ? (
                        <p className="mt-1 text-sm text-ink-2 break-words">{milestone.description}</p>
                      ) : null}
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
