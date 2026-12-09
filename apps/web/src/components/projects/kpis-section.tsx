import { Target } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { FormDrawerButton } from "@/components/ui/form-drawer-button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  FREQUENCY_LABELS,
  KPI_AGGREGATION_LABELS,
  KPI_TYPE_LABELS,
  formatDate,
  type KpiDto,
  type ProjectDetail,
} from "@nirman/shared";
import { AddKpiForm } from "./add-kpi-form";
import { ChangeTargetForm } from "./change-target-form";

function Detail({ term, value }: { term: string; value: string }) {
  return (
    <div>
      <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">{term}</dt>
      <dd className="mt-0.5 text-sm font-medium break-words text-slate-900">{value}</dd>
    </div>
  );
}

function VersionHistory({ kpi }: { kpi: KpiDto }) {
  return (
    <details open={kpi.commitments.length > 1}>
      <summary className="cursor-pointer text-sm font-medium text-indigo-700 hover:text-indigo-900">
        Target history ({kpi.commitments.length})
      </summary>
      <ol className="mt-2 space-y-2">
        {kpi.commitments.map((commitment) => (
          <li key={commitment.id} className="rounded-lg border border-slate-200 bg-slate-50/60 p-3 text-sm">
            <p className="font-medium">
              Version {commitment.version}: {commitment.targetValue} {kpi.unit} by{" "}
              {formatDate(commitment.deadline)}
            </p>
            <p className="break-words text-slate-700">Reason: {commitment.reason}</p>
            <p className="text-xs text-slate-500">
              {commitment.changedByName}, {formatDate(commitment.createdAt)}
            </p>
          </li>
        ))}
      </ol>
    </details>
  );
}

function KpiCard({ projectId, kpi, canManage }: { projectId: string; kpi: KpiDto; canManage: boolean }) {
  const current = kpi.current;
  return (
    <Card>
      <CardHeader actions={<Badge variant="secondary">{KPI_TYPE_LABELS[kpi.type]}</Badge>}>
        <CardTitle className="break-words">{kpi.name}</CardTitle>
        {kpi.milestoneTitle ? <CardDescription>Milestone: {kpi.milestoneTitle}</CardDescription> : null}
      </CardHeader>
      <CardContent className="space-y-4">
        <dl className="grid grid-cols-2 gap-4 rounded-lg border border-slate-100 bg-slate-50/50 p-4 sm:grid-cols-3">
          <Detail
            term="Current target"
            value={current ? `${current.targetValue} ${kpi.unit}` : "Not set"}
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
            <summary className="cursor-pointer text-sm font-medium text-indigo-700 hover:text-indigo-900">Change target</summary>
            <div className="mt-3">
              <ChangeTargetForm
                projectId={projectId}
                kpiId={kpi.id}
                currentTarget={current?.targetValue ?? ""}
                currentDeadline={current?.deadline ?? ""}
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
      {canManage ? (
        <div className="flex justify-end">
          <FormDrawerButton
            buttonLabel="Add KPI"
            title="Add KPI"
            description="What will be measured, and the initial donor commitment target."
          >
            <AddKpiForm projectId={project.id} milestones={project.milestones} />
          </FormDrawerButton>
        </div>
      ) : null}
      {project.kpis.length === 0 ? (
        <EmptyState
          icon={Target}
          title="No KPIs yet"
          description="KPIs are the numbers this project reports to donors."
          action={
            canManage ? (
              <FormDrawerButton buttonLabel="Add KPI" title="Add KPI" variant="outline">
                <AddKpiForm projectId={project.id} milestones={project.milestones} />
              </FormDrawerButton>
            ) : undefined
          }
        />
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {project.kpis.map((kpi) => <KpiCard key={kpi.id} projectId={project.id} kpi={kpi} canManage={canManage} />)}
        </div>
      )}
    </div>
  );
}
