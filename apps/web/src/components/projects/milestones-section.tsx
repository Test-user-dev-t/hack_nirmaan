import Link from "next/link";
import { AlertTriangle, CalendarClock, Clock, Flag } from "lucide-react";
import { Badge, type BadgeProps } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { FormDrawerButton } from "@/components/ui/form-drawer-button";
import { cn } from "@/lib/utils";
import {
  MILESTONE_STATUS_LABELS,
  formatDate,
  type MilestoneStatus,
  type ProjectDetail,
} from "@nirman/shared";
import { apiGet } from "@/lib/api-server";
import { loadDelivery } from "./delivery-data";
import { AddMilestoneForm } from "./add-milestone-form";
import { DeliverySection } from "./delivery-section";

const STATUS: Record<MilestoneStatus, { variant: BadgeProps["variant"]; Icon: typeof Clock; dot: string }> = {
  upcoming: { variant: "secondary", Icon: CalendarClock, dot: "bg-slate-300" },
  due_soon: { variant: "warning", Icon: Clock, dot: "bg-amber-500" },
  overdue: { variant: "danger", Icon: AlertTriangle, dot: "bg-red-500" },
};

export async function MilestonesSection({
  project,
  canManage,
  completedMilestones,
  canSubmit,
  canSetup = false,
  discussion,
}: {
  project: ProjectDetail;
  canManage: boolean;
  completedMilestones: string[];
  canSubmit: boolean;
  canSetup?: boolean;
  discussion?: React.ReactNode;
}) {
  const data = await loadDelivery(project.id, apiGet);
  return (
    <div className="space-y-6">
      <Card>
        <CardHeader
          actions={
            canManage ? (
              <FormDrawerButton
                buttonLabel="Add milestone"
                title="Add milestone"
                size="sm"
                description="A dated checkpoint the project commits to."
              >
                <AddMilestoneForm projectId={project.id} />
              </FormDrawerButton>
            ) : undefined
          }
        >
          <CardTitle>Milestones</CardTitle>
          <CardDescription>A milestone is complete when all its activities are approved as complete.</CardDescription>
        </CardHeader>
        <CardContent>
          {project.milestones.length === 0 ? (
            <EmptyState icon={Flag} title="No milestones yet" description="Add the first checkpoint for this project." />
          ) : (
            <ol className="relative space-y-0">
              {project.milestones.map((milestone, index) => {
                const { variant, Icon, dot } = STATUS[milestone.status];
                const completed = completedMilestones.includes(milestone.id);
                const last = index === project.milestones.length - 1;
                return (
                  <li key={milestone.id} id={`milestone-${milestone.id}`} className="relative flex scroll-mt-24 gap-4 pb-6 last:pb-0 target:rounded-lg target:bg-blue-50">
                    {last ? null : <span className="absolute left-[7px] top-5 h-full w-px bg-slate-200" aria-hidden="true" />}
                    <span className={cn("relative mt-1.5 h-[15px] w-[15px] shrink-0 rounded-full ring-4 ring-white", dot)} aria-hidden="true" />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <p className="font-medium break-words text-slate-900">{milestone.title}</p>
                        <Badge variant={completed ? "success" : variant}>
                          {completed ? "Complete" : <><Icon aria-hidden="true" />{MILESTONE_STATUS_LABELS[milestone.status]}</>}
                        </Badge>
                      </div>
                      <p className="text-sm text-slate-500 tabular-nums">Due {formatDate(milestone.targetDate)}</p>
                      {!completed && milestone.status === "overdue" ? <Link href="#project-activities" className="inline-flex min-h-11 items-center text-sm font-medium text-blue-700 underline">See activities</Link> : null}
                      {milestone.description ? (
                        <p className="mt-1 text-sm text-slate-600 break-words">{milestone.description}</p>
                      ) : null}
                    </div>
                  </li>
                );
              })}
            </ol>
          )}
        </CardContent>
      </Card>
      <DeliverySection project={project} canSetup={canSetup} canSubmit={canSubmit} data={data} />
      {discussion}
    </div>
  );
}
