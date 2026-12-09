import { Target } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { SplitLayout } from "@/components/ui/split-layout";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  FREQUENCY_LABELS,
  KPI_AGGREGATION_LABELS,
  KPI_TYPE_LABELS,
  formatAmount,
  formatDate,
  type KpiDto,
  type ProjectDetail,
} from "@nirman/shared";
import { AddKpiForm } from "./add-kpi-form";

function Detail({ term, value }: { term: string; value: string }) {
  return (
    <div>
      <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">{term}</dt>
      <dd className="mt-0.5 text-sm font-medium break-words text-slate-900">{value}</dd>
    </div>
  );
}

function KpiCard({ kpi }: { kpi: KpiDto }) {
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
            value={current ? `${formatAmount(current.targetValue)} ${kpi.unit}` : "Not set"}
          />
          <Detail term="Deadline" value={current ? formatDate(current.deadline) : "Not set"} />
          <Detail term="Unit" value={kpi.unit} />
          <Detail term="Type" value={KPI_TYPE_LABELS[kpi.type]} />
          <Detail term="Aggregation" value={KPI_AGGREGATION_LABELS[kpi.aggregation]} />
          <Detail term="Reporting" value={FREQUENCY_LABELS[kpi.frequency]} />
        </dl>
      </CardContent>
    </Card>
  );
}

export function KpisSection({ project, canManage }: { project: ProjectDetail; canManage: boolean }) {
  const aside = canManage ? (
    <Card>
      <CardHeader>
        <CardTitle>Add indicator</CardTitle>
        <CardDescription>What will be measured, and the target it is measured against.</CardDescription>
      </CardHeader>
      <CardContent>
        <AddKpiForm projectId={project.id} milestones={project.milestones} />
      </CardContent>
    </Card>
  ) : null;
  return (
    <SplitLayout aside={aside} jumpLabel="Add an indicator">
      {project.kpis.length === 0 ? (
        <EmptyState icon={Target} title="No indicators yet" description="KPIs are the numbers this project reports to donors." />
      ) : (
        project.kpis.map((kpi) => <KpiCard key={kpi.id} kpi={kpi} />)
      )}
    </SplitLayout>
  );
}
