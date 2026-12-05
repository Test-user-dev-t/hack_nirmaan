import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formatDate } from "@/modules/projects/dates";
import type { ProjectDetail } from "@/modules/projects/queries";
import {
  MILESTONE_STATUS_LABELS,
  type MilestoneStatus,
} from "@/modules/projects/status";
import { AddMilestoneForm } from "./add-milestone-form";

const STATUS_STYLES: Record<MilestoneStatus, string> = {
  upcoming: "bg-slate-100 text-slate-800",
  due_soon: "bg-amber-100 text-amber-900",
  overdue: "bg-red-100 text-red-800",
};

export function MilestonesSection({ project, canManage }: { project: ProjectDetail; canManage: boolean }) {
  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle>Milestones</CardTitle>
        </CardHeader>
        <CardContent>
          {project.milestones.length === 0 ? (
            <p className="text-sm text-slate-600">No milestones yet.</p>
          ) : (
            <ul className="divide-y divide-slate-200">
              {project.milestones.map((milestone) => (
                <li key={milestone.id} className="flex flex-wrap items-start justify-between gap-2 py-3">
                  <div className="min-w-0">
                    <p className="font-medium break-words">{milestone.title}</p>
                    <p className="text-sm text-slate-600">Due {formatDate(milestone.targetDate)}</p>
                    {milestone.description ? (
                      <p className="text-sm text-slate-600 break-words">{milestone.description}</p>
                    ) : null}
                  </div>
                  <Badge className={STATUS_STYLES[milestone.status]}>
                    {MILESTONE_STATUS_LABELS[milestone.status]}
                  </Badge>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      {canManage ? (
        <Card>
          <CardHeader>
            <CardTitle>Add milestone</CardTitle>
          </CardHeader>
          <CardContent>
            <AddMilestoneForm projectId={project.id} />
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}
