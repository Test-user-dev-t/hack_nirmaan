import type { KpiProgress } from "@nirman/shared";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { apiGet } from "@/lib/api-server";
import { KpiChart } from "./kpi-chart";

/** Progress on the project's Overview tab: approved figures only. */
export async function KpiProgressCard({ projectId }: { projectId: string }) {
  const { kpis } = await apiGet<{ kpis: KpiProgress[] }>(`/api/dashboard/projects/${encodeURIComponent(projectId)}/kpis`);
  return (
    <Card>
      <CardHeader>
        <CardTitle>KPI progress</CardTitle>
        <CardDescription>Approved data only. Each KPI is compared with its own current target.</CardDescription>
      </CardHeader>
      <CardContent className="px-0 [&_figcaption]:px-5 [&_figure>div:first-of-type]:px-5">
        {kpis.length === 0 ? <p className="px-5 text-sm text-muted-foreground">No KPIs yet.</p> : <KpiChart kpis={kpis} />}
      </CardContent>
    </Card>
  );
}
