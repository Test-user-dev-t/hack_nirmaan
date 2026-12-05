import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { formatDate, toDateOnly } from "@/modules/projects/dates";
import {
  FREQUENCY_LABELS,
  KPI_AGGREGATION_LABELS,
  KPI_TYPE_LABELS,
} from "@/modules/projects/labels";
import type { ProjectDetail } from "@/modules/projects/queries";
import { AddKpiForm } from "./add-kpi-form";
import { ChangeTargetForm } from "./change-target-form";

type Kpi = ProjectDetail["kpis"][number];

function Detail({ term, value }: { term: string; value: string }) {
  return (
    <div>
      <dt className="text-xs text-slate-500">{term}</dt>
      <dd className="text-sm font-medium break-words">{value}</dd>
    </div>
  );
}

function VersionHistory({ kpi }: { kpi: Kpi }) {
  return (
    <details open={kpi.commitments.length > 1}>
      <summary className="cursor-pointer text-sm font-medium text-teal-800">
        Target history ({kpi.commitments.length})
      </summary>
      <ol className="mt-2 space-y-2">
        {kpi.commitments.map((commitment) => (
          <li key={commitment.id} className="rounded-md border border-slate-200 p-3 text-sm">
            <p className="font-medium">
              Version {commitment.version}: {commitment.targetValue.toString()} {kpi.unit} by{" "}
              {formatDate(commitment.deadline)}
            </p>
            <p className="break-words text-slate-700">Reason: {commitment.reason}</p>
            <p className="text-xs text-slate-500">
              {commitment.changedBy.name}, {formatDate(commitment.createdAt)}
            </p>
          </li>
        ))}
      </ol>
    </details>
  );
}

function KpiCard({ projectId, kpi, canManage }: { projectId: string; kpi: Kpi; canManage: boolean }) {
  const current = kpi.current;
  return (
    <Card>
      <CardHeader>
        <CardTitle className="break-words">{kpi.name}</CardTitle>
        {kpi.milestone ? <CardDescription>Milestone: {kpi.milestone.title}</CardDescription> : null}
      </CardHeader>
      <CardContent className="space-y-4">
        <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          <Detail
            term="Current target"
            value={current ? `${current.targetValue.toString()} ${kpi.unit}` : "Not set"}
          />
          <Detail term="Deadline" value={current ? formatDate(current.deadline) : "Not set"} />
          <Detail term="Unit" value={kpi.unit} />
          <Detail term="Type" value={KPI_TYPE_LABELS[kpi.type]} />
          <Detail term="Aggregation" value={KPI_AGGREGATION_LABELS[kpi.aggregation]} />
          <Detail term="Reporting" value={FREQUENCY_LABELS[kpi.frequency]} />
        </dl>
        <VersionHistory kpi={kpi} />
        {canManage ? (
          <details>
            <summary className="cursor-pointer text-sm font-medium text-teal-800">Change target</summary>
            <div className="mt-3">
              <ChangeTargetForm
                projectId={projectId}
                kpiId={kpi.id}
                currentTarget={current?.targetValue.toString() ?? ""}
                currentDeadline={current ? toDateOnly(current.deadline) : ""}
              />
            </div>
          </details>
        ) : null}
      </CardContent>
    </Card>
  );
}

export function KpisSection({ project, canManage }: { project: ProjectDetail; canManage: boolean }) {
  return (
    <div className="space-y-4">
      {project.kpis.length === 0 ? (
        <p className="text-sm text-slate-600">No KPIs yet.</p>
      ) : (
        project.kpis.map((kpi) => (
          <KpiCard key={kpi.id} projectId={project.id} kpi={kpi} canManage={canManage} />
        ))
      )}
      {canManage ? (
        <Card>
          <CardHeader>
            <CardTitle>Add KPI</CardTitle>
          </CardHeader>
          <CardContent>
            <AddKpiForm projectId={project.id} milestones={project.milestones} />
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}
